import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ITransaction extends Document {
  userId: mongoose.Types.ObjectId;
  type: string;
  description: string;
  amount: number;
  status: string;
  metadata?: any;
  reference?: string;
  activationId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const transactionSchema = new Schema<ITransaction>({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  type: {
    type: String,
    required: true,
    enum: [
      'deposit', 'withdrawal', 'account_purchase', 'transfer', 'refund',
      'manual_fund_request', 'number_purchase',
      // The following are actually created by app/api routes but were
      // missing from this enum, which made every Transaction.create() call
      // using them throw a Mongoose ValidationError:
      'admin_credit',      // app/api/admin/add-money
      'admin_debit',       // app/api/admin/deduct-money
      'smm',               // app/api/smm/order, app/api/cart/checkout (smm items)
      'wallet_fund',       // app/api/wallet/fund-paystack, verify-paystack
      'welcome_bonus',     // app/api/wallet/verify-paystack (first-deposit bonus)
      'referral_commission', // lib/referralCommission.ts (ongoing commission on referred users' purchases)
      'referral_bonus',    // lib/neurapayCredit.ts (referrer's ₦500 on referred user's first deposit)
      'coupon_discount',   // app/api/cart/checkout/route.ts (was MISSING - every coupon redemption
                            // was throwing an unhandled ValidationError AFTER the wallet was already
                            // correctly credited, showing the customer a false "checkout failed" error)
      'tier_discount',     // app/api/cart/checkout/route.ts (automatic loyalty tier discount - lib/loyalty.ts)
      'virtual_number',    // app/api/numbers/provider2/buy, dashboard/stats
      // Seller marketplace (Part 1) - the seller earns 'seller_earning' on
      // each sale of their listing; verification and withdrawals each get
      // a matching refund type so a rejection can be reversed cleanly.
      'seller_earning',              // seller's cut credited to their seller wallet on a sale
      'seller_verification_fee',     // ₦20,000/year fee charged from their shopping wallet
      'seller_verification_refund',  // auto-refund if admin rejects the verification
      'seller_withdrawal',           // escrowed out of seller wallet the moment they request payout
      'seller_withdrawal_refund',    // refunded back to seller wallet if admin rejects the withdrawal
      // Child panel resellers (Part 8) - the markup a panel owner earns
      // when one of THEIR customers (tagged via User.panelOwnerId) buys
      // a number/SMM service through their branded page at the panel's
      // marked-up price. Credited to User.panelOwner.walletBalance,
      // completely separate from marketplace seller earnings.
      'panel_earning',
      'custom_domain_fee', // charged from the panel owner's shopping wallet when they pay a quoted domain fee
      'panel_withdrawal',          // escrowed out of panel wallet the moment a panel owner requests payout
      'panel_withdrawal_refund',   // refunded back to panel wallet if admin rejects the withdrawal
      'panel_activation',
      'deposit_bonus',
      'checkin_bonus',             // daily check-in reward (lib/checkin.ts)             // extra credit on bigger deposits (lib/depositBonus.ts)
      'premium_order',             // Premium & Coins order, delivered by hand (lib/premium.ts)
      'panel_prepaid_topup',       // reseller moves money into their prepaid balance (lib/panelPrepaid.ts)
      'panel_prepaid_charge',      // our base price taken from a reseller's prepaid balance on a customer order
      'panel_prepaid_refund',      // that charge given back when the order fails          // one-time fee to open a child panel (app/api/panel/apply)
      'tool_check',                // lib/xCheckBilling.ts (paid X account checker runs, one row per run)
    ]
  },
  description: {
    type: String,
    required: true
  },
  amount: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    required: true,
    // 'refunded' was missing here even though app/api/numbers/provider2/cancel
    // sets it directly, which made every cancel-and-refund throw a
    // ValidationError on save instead of completing.
    enum: ['pending', 'success', 'failed', 'refunded'],
    default: 'pending'
  },
  metadata: {
    type: Schema.Types.Mixed,
    default: {}
  },
  reference: {
    type: String,
    unique: true,
    sparse: true
  },
  activationId: {
    type: String
  }
}, {
  timestamps: true
});

// Prevent overwriting the model if it already exists
const Transaction = (mongoose.models.Transaction as Model<ITransaction>) || mongoose.model<ITransaction>('Transaction', transactionSchema);
export default Transaction;
