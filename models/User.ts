import mongoose, { Schema, Document, Model } from 'mongoose';
import * as bcrypt from 'bcryptjs';

export interface IUser extends Document {
  name: string;
  email: string;
  password: string;
  apiKey: string;
  // Reseller webhook config - if set, sendWebhook() POSTs order-lifecycle
  // events here (number purchased/SMS received/cancelled, SMM order
  // placed, account purchased) instead of the reseller needing to poll.
  // webhookSecret signs every payload (HMAC-SHA256) so the receiver can
  // verify it actually came from us.
  webhookUrl?: string;
  webhookSecret?: string;
  // Admin-set override for trusted/verified resellers who need more than
  // the default 60 req/min - absent for everyone else, who get the
  // shared default in lib/auth.ts.
  apiRateLimitOverride?: number;
  // Admin-assigned personal discount for specific individual customers
  // (e.g. VIP/loyal customers) - separate from the automatic loyalty
  // tier discount, and stacks with it. Applies to SMM/account boosting
  // orders, direct-buy or cart-based.
  personalDiscountPercent?: number;
  walletBalance: number;
  suspended: boolean;
  suspendReason?: string;
  signupIp?: string;
  referralCode: string;
  referredBy?: mongoose.Types.ObjectId;
  twoFactorSecret?: string;
  twoFactorEnabled: boolean;
  neurapayAccounts?: {
    paga?: { accountNumber: string; bankName: string; accountName: string };
    palmpay?: { accountNumber: string; bankName: string; accountName: string };
  };
  resetPasswordTokenHash?: string;
  resetPasswordExpires?: Date;
  // Explicitly false only for accounts created after this feature shipped -
  // existing accounts are left as undefined and treated as verified
  // everywhere in the app (checked as `=== false`, never `!== true`), so
  // nobody who already had a working account suddenly gets locked out or
  // nagged by a feature that didn't exist when they signed up.
  emailVerified?: boolean;
  verificationTokenHash?: string;
  verificationTokenExpires?: Date;
  // Marketplace seller state. Deliberately separate from walletBalance
  // (the shopping wallet) - earnings and spending stay apart so a seller
  // can't launder withdrawal-restricted earnings as ordinary spendable
  // credit, and so withdrawal accounting never mixes with regular
  // purchase history. 'enabled' flips true the first time someone
  // creates their first seller listing - a separate "apply to sell" gate,
  // distinct from 'verified' (the paid ₦20,000/year status that unlocks
  // the lower 10% commission rate instead of the default 25%).
  seller?: {
    enabled: boolean;
    walletBalance: number;
    verified: boolean;
    verifiedUntil?: Date;
    bankName?: string;
    accountNumber?: string;
    accountName?: string;
  };
  // Counts attempts to share contact info (email, phone, WhatsApp/
  // Telegram, external links) inside a dispute chat - see
  // lib/contactInfoFilter.ts. Each violation is blocked before it ever
  // reaches the other party; this count is what escalates a repeat
  // offender toward suspension rather than an endless string of warnings.
  chatViolationCount?: number;
  // Set on a user who SIGNED UP through a specific reseller's branded
  // mini-site (/shop/[slug]) - identifies which panel owner they belong
  // to for both display and revenue-split purposes. Absent for everyone
  // who signed up directly on the main site.
  panelOwnerId?: mongoose.Types.ObjectId;
  // Present only on users who ARE running their own branded reseller
  // panel. Separate from `seller` (marketplace product sales) - this is
  // specifically for reselling SERVICES (numbers/SMM) at their own
  // markup through their own branded page, so earnings are tracked
  // independently and never mixed with marketplace product income.
  // Reseller's encrypted Paystack secret key (lib/secretBox). Top-level and
  // select:false so it is never returned with panelOwner.
  panelGatewaySecret?: string;
  checkIn?: { last?: string; streak?: number };
  panelOwner?: {
    enabled: boolean;
    // A chosen slug becomes a public URL (/shop/[slug]) - approval exists
    // specifically to catch impersonation attempts (e.g. picking a slug
    // designed to look official) before the panel ever goes live, same
    // spirit as marketplace product review.
    status: 'pending' | 'approved' | 'rejected';
    rejectionReason?: string;
    slug: string;
    displayName: string;
    logoUrl?: string;
    accentColor?: string;
    contactLink?: string;
    // Percentage added ON TOP of our normal customer-facing price for
    // each category - e.g. 20 means the panel's customers pay 20% more
    // than our own direct price, and that 20% becomes the panel owner's
    // earning on the sale.
    markups: {
      numbers: number;
      smm: number;
      // Added alongside extending panel resale to cover everything on
      // the site, not just numbers/SMM - catalog (your own inventory)
      // and marketplace (seller listings) are kept separately
      // controllable even though they share the same underlying
      // CatalogProduct model, since a panel owner may want a different
      // margin on their own trusted catalog vs third-party sellers.
      catalog: number;
      marketplace: number;
      accounts: number;
      // Logs (HStora) is a completely separate upstream/purchase route
      // from Accounts (BenOTP) despite sitting right next to it in the
      // UI - easy to miss, and was in fact missed on the first pass
      // extending panel markup beyond numbers/SMM.
      logs: number;
      premium?: number;
    };
    walletBalance: number;
    // Prepaid balance for "own payment gateway" panels: the reseller tops
    // this up, and our base price is taken from it on each of their
    // customers' orders. Unused until the gateway is switched on.
    prepaidBalance?: number;
    prepaidAlertThreshold?: number;
    // Reseller's own Paystack. Secret key is stored encrypted (lib/secretBox).
    // `enabled` is switched on by the admin (step 3); until then the keys
    // are saved and checked but nothing uses them.
    gateway?: {
      provider?: 'paystack';
      publicKey?: string;
      secretKeyLast4?: string;
      mode?: 'live' | 'test';
      verifiedAt?: Date;
      businessName?: string;
      enabled?: boolean;
    };
    // Custom domain add-on - a quote-based flow since cost varies by
    // domain (a short/premium name costs more than a generic one), not
    // a fixed platform price. The actual DNS/Vercel connection is done
    // manually outside this app - this just tracks the request lifecycle
    // and, once 'connected', is what middleware.ts uses to route that
    // domain's traffic to this panel's shop pages.
    customDomain?: string;
    customDomainStatus?: 'none' | 'requested' | 'quoted' | 'paid' | 'connected' | 'rejected';
    customDomainFee?: number;
    customDomainNote?: string;
  };
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidatePassword: string): Promise<boolean>;
}

const UserSchema: Schema<IUser> = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    apiKey: { type: String, default: '' },
    webhookUrl: { type: String, default: '' },
    webhookSecret: { type: String, default: '' },
    apiRateLimitOverride: { type: Number },
    personalDiscountPercent: { type: Number, min: 0, max: 100 },
    walletBalance: { type: Number, default: 0 },
    suspended: { type: Boolean, default: false },
    suspendReason: { type: String, default: '' },
    // Used only for admin fraud/risk detection (multi-account-per-IP
    // signup abuse) - never shown to the user themselves.
    signupIp: { type: String, index: true },
    referralCode: { type: String, unique: true, sparse: true },
    referredBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    twoFactorSecret: { type: String, default: null },
    twoFactorEnabled: { type: Boolean, default: false },
    // Each user gets ONE fixed NeuraPay virtual account per provider
    // channel, generated once and reused forever - NOT regenerated on
    // every visit to the fund page. Customers can transfer to the same
    // account number any number of times.
    neurapayAccounts: {
      paga: {
        accountNumber: { type: String },
        bankName: { type: String },
        accountName: { type: String },
      },
      palmpay: {
        accountNumber: { type: String },
        bankName: { type: String },
        accountName: { type: String },
      },
    },
    // Only the HASH of the reset token is ever stored, same reasoning as
    // the password itself - if the database were ever exposed, a stored
    // raw token would let anyone reset any account. The raw token only
    // ever exists in the emailed link, never persisted.
    resetPasswordTokenHash: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
    emailVerified: { type: Boolean, default: false },
    verificationTokenHash: { type: String, default: null },
    verificationTokenExpires: { type: Date, default: null },
    seller: {
      enabled: { type: Boolean, default: false },
      walletBalance: { type: Number, default: 0 },
      verified: { type: Boolean, default: false },
      verifiedUntil: { type: Date },
      bankName: { type: String },
      accountNumber: { type: String },
      accountName: { type: String },
    },
    chatViolationCount: { type: Number, default: 0 },
    panelOwnerId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    panelGatewaySecret: { type: String, select: false },
    checkIn: { last: { type: String }, streak: { type: Number, default: 0 } },
    panelOwner: {
      enabled: { type: Boolean, default: false },
      status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
      rejectionReason: { type: String },
      // NO default here - a sparse unique index only skips documents
      // where the field is genuinely ABSENT, not documents where it's
      // explicitly set to null. `default: null` was making Mongoose
      // write null into every single new user's document (not just
      // panel applicants), so the very first regular registration after
      // this schema existed silently "claimed" null, and every
      // registration since has been colliding against them with a
      // duplicate-key error - this is the live bug that broke new
      // signups entirely.
      slug: { type: String, unique: true, sparse: true, lowercase: true },
      displayName: { type: String },
      logoUrl: { type: String },
      accentColor: { type: String },
      // Their own WhatsApp/Telegram/email link, shown on their branded
      // landing page ALONGSIDE the built-in support chat, not replacing
      // it - the actual numbers/SMM/accounts are still fulfilled by our
      // own infrastructure behind the scenes, so a panel owner can't
      // fully take over support for issues only we can actually fix,
      // but they should absolutely be reachable directly for their own
      // customer relationship.
      contactLink: { type: String, default: '' },
      markups: {
        numbers: { type: Number, default: 15, min: 0, max: 200 },
        smm: { type: Number, default: 15, min: 0, max: 200 },
        catalog: { type: Number, default: 15, min: 0, max: 200 },
        marketplace: { type: Number, default: 15, min: 0, max: 200 },
        accounts: { type: Number, default: 15, min: 0, max: 200 },
        logs: { type: Number, default: 15, min: 0, max: 200 },
        premium: { type: Number, default: 15, min: 0, max: 200 },
      },
      walletBalance: { type: Number, default: 0 },
      prepaidBalance: { type: Number, default: 0 },
      prepaidAlertThreshold: { type: Number, default: 5000 },
      gateway: {
        provider: { type: String },
        publicKey: { type: String },
        secretKeyLast4: { type: String },
        mode: { type: String },
        verifiedAt: { type: Date },
        businessName: { type: String },
        enabled: { type: Boolean, default: false },
      },
      // unique+sparse (same pattern as panelOwner.slug above) - MongoDB
      // itself now guarantees no two panel owners can ever end up with
      // the same domain, on top of the application-level check in
      // app/api/panel/domain/request/route.ts. sparse matters here
      // specifically because every panel owner who hasn't requested a
      // domain has this as null, and a plain unique index (without
      // sparse) would incorrectly treat those as duplicates of each
      // other and break for the second such user.
      // Same fix as panelOwner.slug above, same reasoning - no default,
      // for the exact same sparse-index-vs-explicit-null reason.
      customDomain: { type: String, unique: true, sparse: true },
      customDomainStatus: {
        type: String,
        enum: ['none', 'requested', 'quoted', 'paid', 'connected', 'rejected'],
        default: 'none',
      },
      customDomainFee: { type: Number },
      customDomainNote: { type: String },
    },
  },
  { timestamps: true }
);

// Plain async hook (no `next` callback needed - Mongoose supports this
// directly) so the password is hashed exactly once, right before saving,
// no matter which route creates or updates the user. Callers should always
// pass a PLAIN TEXT password and let this hook hash it - hashing it again
// before calling .create()/.save() would double-hash it and break login.
UserSchema.pre('save', async function () {
  if (!this.referralCode) {
    // Short, URL-friendly code generated once per user - collisions are
    // astronomically unlikely at this length but the unique index will
    // reject a duplicate insert if it ever happens.
    this.referralCode = require('crypto').randomBytes(4).toString('hex');
  }
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

UserSchema.methods.comparePassword = async function (candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

export default (mongoose.models.User as Model<IUser>) || mongoose.model<IUser>('User', UserSchema);
