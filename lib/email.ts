import { Resend } from 'resend';
import { SITE_URL } from '@/lib/brand';

// Built lazily inside sendEmail (not at module scope) - the Resend SDK's
// own constructor throws immediately if no key is passed, which used to
// crash this file just from being IMPORTED (e.g. during Next's build-time
// page-data collection) in any environment without RESEND_API_KEY set,
// before the "not configured" guard below ever got a chance to run.
let resend: Resend | null = null;

// Sending from a Resend-verified domain (your own domain) is required for
// production - until that's set up, Resend's sandbox will only deliver to
// the email address you signed up with.
const FROM_ADDRESS = process.env.RESEND_FROM_EMAIL || 'BestPlugMarketplace <noreply@bestplugmarketplace.com>';

async function sendEmail(to: string, subject: string, html: string) {
  if (!process.env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY not configured - skipping email send');
    return { success: false, error: 'Email not configured' };
  }

  if (!resend) {
    resend = new Resend(process.env.RESEND_API_KEY);
  }

  try {
    const result = await resend.emails.send({
      from: FROM_ADDRESS,
      to,
      subject,
      html,
    });
    return { success: true, result };
  } catch (error: any) {
    console.error('Failed to send email:', error?.message || error);
    return { success: false, error: error?.message || 'Email send failed' };
  }
}

function wrapTemplate(title: string, bodyHtml: string) {
  return `
  <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #1f2937;">
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="font-size: 22px; font-weight: 800;">
        <span style="color: #1f2937;">BestPlug</span><span style="color: #16a34a;">Marketplace</span>
      </span>
    </div>
    <h2 style="font-size: 18px; margin-bottom: 16px;">${title}</h2>
    ${bodyHtml}
    <p style="margin-top: 32px; font-size: 12px; color: #9ca3af;">
      This is an automated message from BestPlugMarketplace. If you didn't expect this email, you can ignore it.
    </p>
  </div>`;
}

export async function sendSellerOrderPlacedEmail(params: {
  to: string;
  productName: string;
  amount: number;
  isPhysical: boolean;
}) {
  const { to, productName, amount, isPhysical } = params;
  const html = wrapTemplate('You Made a Sale!', `
    <p>Someone just bought <strong>${productName}</strong> for ₦${amount.toLocaleString()}.</p>
    ${isPhysical ? '<p>This is a physical item - head to your orders to see the shipping address and mark it as shipped once it\'s on the way.</p>' : '<p>It was delivered automatically - nothing further needed from you right now.</p>'}
    <p style="margin-top: 16px;">Your payout is held for a short review period before it's available to withdraw - see <a href="${SITE_URL}/sell/orders">your orders</a> for details.</p>
  `);
  return sendEmail(to, `You made a sale - ${productName}`, html);
}

export async function sendProductReviewEmail(params: {
  to: string;
  productName: string;
  approved: boolean;
  rejectionReason?: string;
}) {
  const { to, productName, approved, rejectionReason } = params;
  const html = wrapTemplate(approved ? 'Listing Approved' : 'Listing Not Approved', `
    <p>Your listing <strong>${productName}</strong> was ${approved ? 'approved and is now live on the marketplace' : 'not approved'}.</p>
    ${!approved && rejectionReason ? `<p style="color: #6b7280;">Reason: ${rejectionReason}</p>` : ''}
    <p style="margin-top: 16px;">${approved ? 'View it at' : 'You can edit and resubmit it from'} <a href="${SITE_URL}/sell">your seller dashboard</a>.</p>
  `);
  return sendEmail(to, approved ? `Listing approved - ${productName}` : `Listing not approved - ${productName}`, html);
}

export async function sendSellerVerificationReviewEmail(params: {
  to: string;
  approved: boolean;
  rejectionReason?: string;
}) {
  const { to, approved, rejectionReason } = params;
  const html = wrapTemplate(approved ? 'You\'re Verified!' : 'Verification Not Approved', `
    <p>${approved
      ? 'Your seller verification was approved - you now get the reduced 10% commission rate for the next year.'
      : 'Your seller verification application was not approved, and your fee has been refunded to your wallet.'}</p>
    ${!approved && rejectionReason ? `<p style="color: #6b7280;">Reason: ${rejectionReason}</p>` : ''}
    <p style="margin-top: 16px;">See <a href="${SITE_URL}/sell">your seller dashboard</a> for details.</p>
  `);
  return sendEmail(to, approved ? 'You\'re verified on BestPlugMarketplace' : 'Seller verification update', html);
}

export async function sendWithdrawalProcessedEmail(params: {
  to: string;
  amount: number;
  paid: boolean;
  rejectionReason?: string;
}) {
  const { to, amount, paid, rejectionReason } = params;
  const html = wrapTemplate(paid ? 'Withdrawal Sent' : 'Withdrawal Not Approved', `
    <p>${paid
      ? `Your withdrawal of ₦${amount.toLocaleString()} has been sent to your bank account.`
      : `Your withdrawal request for ₦${amount.toLocaleString()} was not approved, and the amount has been returned to your seller wallet.`}</p>
    ${!paid && rejectionReason ? `<p style="color: #6b7280;">Reason: ${rejectionReason}</p>` : ''}
    <p style="margin-top: 16px;">See <a href="${SITE_URL}/sell">your seller dashboard</a> for details.</p>
  `);
  return sendEmail(to, paid ? 'Withdrawal sent' : 'Withdrawal update', html);
}

export async function sendDisputeMessageEmail(params: {
  to: string;
  productName: string;
  disputeId: string;
}) {
  const { to, productName, disputeId } = params;
  const html = wrapTemplate('New Dispute Message', `
    <p>There's a new message in the dispute for <strong>${productName}</strong>.</p>
    <p style="margin-top: 16px;"><a href="${SITE_URL}/disputes/${disputeId}">View the conversation</a>.</p>
  `);
  return sendEmail(to, `New message - dispute for ${productName}`, html);
}

export async function sendDisputeResolvedEmail(params: {
  to: string;
  productName: string;
  wonByRecipient: boolean;
}) {
  const { to, productName, wonByRecipient } = params;
  const html = wrapTemplate('Dispute Resolved', `
    <p>The dispute for <strong>${productName}</strong> has been resolved ${wonByRecipient ? 'in your favor' : ''}.</p>
    <p style="margin-top: 16px;">See <a href="${SITE_URL}/disputes">your disputes</a> for details.</p>
  `);
  return sendEmail(to, `Dispute resolved - ${productName}`, html);
}

export async function sendOrderConfirmationEmail(params: {
  to: string;
  productName: string;
  quantity: number;
  amount: number;
  orderId: string;
}) {
  const { to, productName, quantity, amount, orderId } = params;
  const html = wrapTemplate('Order Confirmed', `
    <p>Your purchase was successful.</p>
    <table style="width: 100%; border-collapse: collapse; margin-top: 12px;">
      <tr><td style="padding: 6px 0; color: #6b7280;">Order ID</td><td style="padding: 6px 0; text-align: right;">${orderId}</td></tr>
      <tr><td style="padding: 6px 0; color: #6b7280;">Product</td><td style="padding: 6px 0; text-align: right;">${productName}</td></tr>
      <tr><td style="padding: 6px 0; color: #6b7280;">Quantity</td><td style="padding: 6px 0; text-align: right;">${quantity}</td></tr>
      <tr><td style="padding: 6px 0; color: #6b7280;">Amount</td><td style="padding: 6px 0; text-align: right;">₦${amount.toLocaleString()}</td></tr>
    </table>
    <p style="margin-top: 16px;">You can view full order details in your <a href="${SITE_URL}/orders">order history</a>.</p>
  `);
  return sendEmail(to, `Order Confirmed - ${productName}`, html);
}

export async function sendWalletFundedEmail(params: {
  to: string;
  amount: number;
  newBalance: number;
}) {
  const { to, amount, newBalance } = params;
  const html = wrapTemplate('Wallet Funded', `
    <p>Your wallet has been credited.</p>
    <table style="width: 100%; border-collapse: collapse; margin-top: 12px;">
      <tr><td style="padding: 6px 0; color: #6b7280;">Amount Added</td><td style="padding: 6px 0; text-align: right;">₦${amount.toLocaleString()}</td></tr>
      <tr><td style="padding: 6px 0; color: #6b7280;">New Balance</td><td style="padding: 6px 0; text-align: right;">₦${newBalance.toLocaleString()}</td></tr>
    </table>
  `);
  return sendEmail(to, 'Wallet Funded Successfully', html);
}

export async function sendVerificationEmail(params: {
  to: string;
  verifyUrl: string;
}) {
  const { to, verifyUrl } = params;
  const html = wrapTemplate('Verify Your Email', `
    <p>Welcome to BestPlugMarketplace! Please confirm this is your email address - this link expires in 24 hours.</p>
    <p style="text-align: center; margin: 24px 0;">
      <a href="${verifyUrl}" style="background: #16a34a; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">Verify Email</a>
    </p>
    <p style="font-size: 13px; color: #6b7280;">If you didn't create an account with us, you can safely ignore this email.</p>
  `);
  return sendEmail(to, 'Verify Your Email - BestPlugMarketplace', html);
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
}) {
  const { to, resetUrl } = params;
  const html = wrapTemplate('Reset Your Password', `
    <p>We received a request to reset your password. Click the button below to choose a new one - this link expires in 1 hour and can only be used once.</p>
    <p style="text-align: center; margin: 24px 0;">
      <a href="${resetUrl}" style="background: #16a34a; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">Reset Password</a>
    </p>
    <p style="font-size: 13px; color: #6b7280;">If you didn't request this, you can safely ignore this email - your password will not be changed.</p>
  `);
  return sendEmail(to, 'Reset Your Password', html);
}

export async function sendTicketReplyEmail(params: {
  to: string;
  subject: string;
  message: string;
}) {
  const { to, subject, message } = params;
  const html = wrapTemplate('Support Reply', `
    <p>You have a new reply on your support ticket: <strong>${subject}</strong></p>
    <div style="background: #f9fafb; border-radius: 8px; padding: 12px; margin-top: 12px; white-space: pre-wrap;">${message}</div>
    <p style="margin-top: 16px;">View the full conversation in your <a href="${SITE_URL}/support">support ticket</a>.</p>
  `);
  return sendEmail(to, `New reply: ${subject}`, html);
}

const escapeHtml = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export async function sendBackInStockEmail(params: {
  to: string;
  productName: string;
  productUrl: string;
}) {
  const { to, productName, productUrl } = params;
  const name = escapeHtml(productName);
  const html = wrapTemplate('Back in Stock', `
    <p>Good news. An item you asked us to watch is available again:</p>
    <p style="font-weight: 600; margin: 12px 0;">${name}</p>
    <p><a href="${escapeHtml(productUrl)}">View it now</a></p>
    <p style="margin-top: 16px; color: #6b7280; font-size: 13px;">Stock can sell out again quickly. You asked for this one-time alert on our site, and we won't email you about this item again unless you ask.</p>
  `);
  return sendEmail(to, `Back in stock: ${productName.slice(0, 80)}`, html);
}
