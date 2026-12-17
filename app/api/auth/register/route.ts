import { runAfterResponse } from '@/lib/background';
import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import crypto from 'crypto';
import { checkRateLimit, getClientIp } from '@/lib/rateLimit';
import { sendVerificationEmail } from '@/lib/email';
import { flagUser } from '@/lib/riskFlags';
import { getRequestBaseUrl } from '@/lib/getRequestBaseUrl';
import { isOwnHost } from '@/lib/ownHosts';

// Small, well-known list of disposable/temp-mail domains. Not exhaustive
// (new ones appear constantly) - this is a low-confidence signal for the
// admin to weigh, not a hard block, since false positives (a legitimate
// provider we don't recognize) would otherwise lock out real users.
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com', 'tempmail.com', 'temp-mail.org', 'guerrillamail.com',
  '10minutemail.com', 'yopmail.com', 'throwaway.email', 'trashmail.com',
  'sharklasers.com', 'getnada.com', 'dispostable.com', 'fakeinbox.com',
  'mintemail.com', 'moakt.com', 'tempail.com', 'emailondeck.com',
  'maildrop.cc', 'mohmal.com', 'discard.email', 'mailnesia.com',
]);

export async function POST(request: Request) {
  try {
    await dbConnect();

    const ip = getClientIp(request);
    // Registration is cheap to abuse (spam accounts, enumeration probing),
    // so it gets its own limit separate from login.
    const limit = await checkRateLimit(`register:ip:${ip}`, 5, 60 * 60 * 1000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many signup attempts. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const { name, email, password, ref, panelSlug } = body;

    if (!name || !email || !password) {
      return NextResponse.json({ error: 'Please fill all fields' }, { status: 400 });
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(String(email))) {
      return NextResponse.json({ error: 'Please enter a valid email address' }, { status: 400 });
    }

    if (String(password).length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 });
    }

    const existingUser = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (existingUser) {
      return NextResponse.json({ error: 'User already exists' }, { status: 400 });
    }

    // Cryptographically random, not Math.random() - this is handed to the
    // user as their API key, so it needs to be unguessable.
    const apiKey = 'bestplug_' + crypto.randomBytes(20).toString('hex');

    // Same pattern as password reset: only the HASH is stored, the raw
    // token only ever exists in the emailed link.
    const rawVerificationToken = crypto.randomBytes(32).toString('hex');
    const verificationTokenHash = crypto.createHash('sha256').update(rawVerificationToken).digest('hex');
    const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

    // Pass the PLAIN password - the schema's pre('save') hook hashes it
    // exactly once. Hashing it here too would double-hash it, which would
    // make login fail even with the correct password.
    // A bad/unknown ref code should never block signup - just skip linking
    // the referrer rather than failing the whole registration.
    let referredBy = null;
    if (ref && typeof ref === 'string') {
      const referrer = await User.findOne({ referralCode: ref.trim() });
      if (referrer) referredBy = referrer._id;
    }

    // Same permissive pattern as referral codes - a bad/unknown/inactive
    // panel slug should never block signup, just skip the tagging. Set
    // ONCE at registration and permanent from then on - this is what
    // makes every future purchase by this customer, anywhere on the
    // site, attribute pricing/earnings to this specific panel.
    //
    // Checked TWO ways, not just the query param: relying only on
    // ?panel=slug meant anyone who bypassed the branded landing page
    // (a direct link to /register, a bookmark, refreshing mid-signup)
    // registered as an untagged regular customer even though they were
    // genuinely on that panel's own domain the whole time - which
    // silently meant zero markup and zero earnings for the panel owner
    // with no visible error anywhere. The domain check below covers
    // that case; the query param stays as a second path for anyone
    // sharing a plain ?panel= link on the default path-based site.
    let panelOwnerId = null;
    const registerHost = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';
    if (registerHost && !isOwnHost(registerHost)) {
      const domainOwner = await User.findOne({
        'panelOwner.customDomain': registerHost,
        'panelOwner.customDomainStatus': 'connected',
      });
      if (domainOwner) panelOwnerId = domainOwner._id;
    }
    if (!panelOwnerId && panelSlug && typeof panelSlug === 'string') {
      const panelOwner = await User.findOne({ 'panelOwner.slug': panelSlug.trim().toLowerCase(), 'panelOwner.enabled': true });
      if (panelOwner) panelOwnerId = panelOwner._id;
    }

    const normalizedEmail = String(email).toLowerCase().trim();

    const newUser = await User.create({
      name,
      email: normalizedEmail,
      password,
      apiKey,
      walletBalance: 0,
      referredBy,
      panelOwnerId,
      emailVerified: false,
      verificationTokenHash,
      verificationTokenExpires: new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS),
      signupIp: ip,
    });

    // Fraud/risk signals - both are informational only and never block
    // or delay the signup response itself.
    const emailDomain = normalizedEmail.split('@')[1];
    if (emailDomain && DISPOSABLE_EMAIL_DOMAINS.has(emailDomain)) {
      flagUser({
        userId: newUser._id,
        type: 'disposable_email_signup',
        severity: 'low',
        reason: `Signed up with a known disposable email domain (${emailDomain})`,
        metadata: { email: normalizedEmail, ip },
      });
    }

    if (ip && ip !== 'unknown') {
      User.countDocuments({ signupIp: ip })
        .then((countFromThisIp) => {
          if (countFromThisIp >= 3) {
            flagUser({
              userId: newUser._id,
              type: 'multi_account_same_ip',
              severity: 'medium',
              reason: `${countFromThisIp} accounts have now signed up from this IP address`,
              metadata: { ip, accountCount: countFromThisIp },
            });
          }
        })
        .catch((err) => console.error('Multi-account IP check failed:', err.message));
    }

    const siteUrl = getRequestBaseUrl(request);
    const verifyUrl = `${siteUrl}/verify-email?token=${rawVerificationToken}&email=${encodeURIComponent(normalizedEmail)}`;
    runAfterResponse(() => sendVerificationEmail({ to: normalizedEmail, verifyUrl }));

    return NextResponse.json({
      success: true,
      message: 'Account created successfully',
      user: {
        name: newUser.name,
        email: newUser.email
      }
    });
  } catch (error: any) {
    console.error('Register error:', error);
    return NextResponse.json({ 
      error: error.message || 'Server error' 
    }, { status: 500 });
  }
}
