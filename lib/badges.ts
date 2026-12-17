import mongoose from 'mongoose';
import Transaction from '@/models/Transaction';
import User from '@/models/User';
import Review from '@/models/Review';
import { getLifetimeSpend, getTierForSpend } from '@/lib/loyalty';

export interface BadgeStats {
  accountAgeDays: number;
  orderCount: number;
  referredCount: number;
  walletFundCount: number;
  lifetimeSpend: number;
  // Added alongside the marketplace/reviews/security features, which
  // didn't exist yet when the original 5 categories above were defined.
  sellerSaleCount: number;
  sellerVerified: boolean;
  reviewCount: number;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  loyaltyTier: 'Bronze' | 'Silver' | 'Gold' | 'Platinum';
}

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  category: 'purchases' | 'referrals' | 'longevity' | 'wallet' | 'spending' | 'reviews' | 'trust' | 'tiers';
  // Returns how far into the badge the user is (0 to target) so a locked
  // badge can show "7 / 10 orders" instead of just a lock icon - seeing
  // the gap is what makes people come back to close it.
  target: number;
  progress: (stats: BadgeStats) => number;
}

// Deliberately separate from LOYALTY_TIERS in lib/loyalty.ts: tiers grant
// an automatic discount and are purely about lifetime spend. Badges are
// pure recognition (no monetary effect) across several different kinds of
// engagement - purchases, referrals, how long someone's stuck around, and
// whether they've funded their wallet at all - which is what makes this
// useful for retention beyond "spend more, save more."
// Lets a tier badge check "at least this tier" with a simple numeric
// comparison instead of a chain of string equality checks.
const TIER_RANK: Record<BadgeStats['loyaltyTier'], number> = { Bronze: 0, Silver: 1, Gold: 2, Platinum: 3 };

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'first_purchase',
    name: 'First Purchase',
    description: 'Complete your first order',
    icon: '🎉',
    category: 'purchases',
    target: 1,
    progress: (s) => s.orderCount,
  },
  {
    id: 'regular_customer',
    name: 'Regular Customer',
    description: 'Complete 10 orders',
    icon: '🛍️',
    category: 'purchases',
    target: 10,
    progress: (s) => s.orderCount,
  },
  {
    id: 'power_user',
    name: 'Power User',
    description: 'Complete 50 orders',
    icon: '⚡',
    category: 'purchases',
    target: 50,
    progress: (s) => s.orderCount,
  },
  {
    id: 'century_club',
    name: 'Century Club',
    description: 'Complete 100 orders',
    icon: '💯',
    category: 'purchases',
    target: 100,
    progress: (s) => s.orderCount,
  },
  {
    id: 'referral_rookie',
    name: 'Referral Rookie',
    description: 'Refer 1 friend',
    icon: '🤝',
    category: 'referrals',
    target: 1,
    progress: (s) => s.referredCount,
  },
  {
    id: 'community_builder',
    name: 'Community Builder',
    description: 'Refer 5 friends',
    icon: '🌱',
    category: 'referrals',
    target: 5,
    progress: (s) => s.referredCount,
  },
  {
    id: 'networker',
    name: 'Networker',
    description: 'Refer 10 friends',
    icon: '🌐',
    category: 'referrals',
    target: 10,
    progress: (s) => s.referredCount,
  },
  {
    id: 'funded_up',
    name: 'Funded Up',
    description: 'Fund your wallet for the first time',
    icon: '💳',
    category: 'wallet',
    target: 1,
    progress: (s) => s.walletFundCount,
  },
  {
    id: 'one_month_in',
    name: 'One Month In',
    description: 'Be a member for 30 days',
    icon: '📅',
    category: 'longevity',
    target: 30,
    progress: (s) => s.accountAgeDays,
  },
  {
    id: 'half_year_veteran',
    name: 'Half-Year Veteran',
    description: 'Be a member for 180 days',
    icon: '🗓️',
    category: 'longevity',
    target: 180,
    progress: (s) => s.accountAgeDays,
  },
  {
    id: 'one_year_strong',
    name: 'One Year Strong',
    description: 'Be a member for 365 days',
    icon: '🎂',
    category: 'longevity',
    target: 365,
    progress: (s) => s.accountAgeDays,
  },
  {
    id: 'big_spender',
    name: 'Big Spender',
    description: 'Reach ₦50,000 in lifetime spend',
    icon: '💰',
    category: 'spending',
    target: 50_000,
    progress: (s) => s.lifetimeSpend,
  },
  {
    id: 'elite_spender',
    name: 'Elite Spender',
    description: 'Reach ₦500,000 in lifetime spend',
    icon: '👑',
    category: 'spending',
    target: 500_000,
    progress: (s) => s.lifetimeSpend,
  },

  // Reviews - didn't exist until the marketplace review system was built.
  {
    id: 'first_review',
    name: 'First Review',
    description: 'Leave your first product review',
    icon: '⭐',
    category: 'reviews',
    target: 1,
    progress: (s) => s.reviewCount,
  },
  {
    id: 'trusted_reviewer',
    name: 'Trusted Reviewer',
    description: 'Leave 5 product reviews',
    icon: '🌟',
    category: 'reviews',
    target: 5,
    progress: (s) => s.reviewCount,
  },

  // Trust & safety - recognizes the account-security features, not just
  // spending or activity.
  {
    id: 'verified_account',
    name: 'Verified Account',
    description: 'Verify your email address',
    icon: '📧',
    category: 'trust',
    target: 1,
    progress: (s) => (s.emailVerified ? 1 : 0),
  },
  {
    id: 'two_factor_champion',
    name: 'Two-Factor Champion',
    description: 'Turn on two-factor authentication',
    icon: '🔐',
    category: 'trust',
    target: 1,
    progress: (s) => (s.twoFactorEnabled ? 1 : 0),
  },

  // Loyalty tier milestones - a separate recognition from the discount
  // itself (lib/loyalty.ts), since reaching a tier is worth celebrating
  // on its own, not just the % off it grants.
  {
    id: 'silver_status',
    name: 'Silver Status',
    description: 'Reach Silver loyalty tier',
    icon: '🥈',
    category: 'tiers',
    target: 1,
    progress: (s) => (TIER_RANK[s.loyaltyTier] >= TIER_RANK.Silver ? 1 : 0),
  },
  {
    id: 'gold_status',
    name: 'Gold Status',
    description: 'Reach Gold loyalty tier',
    icon: '🥇',
    category: 'tiers',
    target: 1,
    progress: (s) => (TIER_RANK[s.loyaltyTier] >= TIER_RANK.Gold ? 1 : 0),
  },
  {
    id: 'platinum_status',
    name: 'Platinum Status',
    description: 'Reach Platinum loyalty tier',
    icon: '💎',
    category: 'tiers',
    target: 1,
    progress: (s) => (TIER_RANK[s.loyaltyTier] >= TIER_RANK.Platinum ? 1 : 0),
  },
];

export interface EarnedBadge extends BadgeDefinition {
  earned: boolean;
  current: number;
}

// Everything here is derived live from existing data, the same way
// lib/loyalty.ts computes the spend tier live rather than storing an
// "awarded tier" - so a badge can never be missed, double-awarded, or
// left stale by a bug in some separate awarding job.
export async function getBadgeProgress(userId: string): Promise<EarnedBadge[]> {
  const objectId = new mongoose.Types.ObjectId(userId);

  const [user, orderCount, referredCount, walletFundCount, lifetimeSpend, sellerSaleCount, reviewCount] =
    await Promise.all([
      User.findById(userId).select('createdAt emailVerified twoFactorEnabled seller.verified'),
      Transaction.countDocuments({
        userId: objectId,
        type: { $in: ['account_purchase', 'smm', 'virtual_number'] },
        status: 'success',
      }),
      User.countDocuments({ referredBy: userId }),
      Transaction.countDocuments({ userId: objectId, type: 'wallet_fund', status: 'success' }),
      getLifetimeSpend(userId),
      // Every status except a lost-dispute refund counts as a real sale -
      // held/pending earnings are still a genuine sale that happened,
      // just not yet released to the seller's wallet.
      Transaction.countDocuments({ userId: objectId, type: 'seller_earning', status: { $ne: 'refunded' } }),
      Review.countDocuments({ userId: objectId }),
    ]);

  const accountAgeDays = user?.createdAt
    ? Math.floor((Date.now() - new Date(user.createdAt).getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  const stats: BadgeStats = {
    accountAgeDays,
    orderCount,
    referredCount,
    walletFundCount,
    lifetimeSpend,
    sellerSaleCount,
    sellerVerified: !!user?.seller?.verified,
    reviewCount,
    emailVerified: !!user?.emailVerified,
    twoFactorEnabled: !!user?.twoFactorEnabled,
    loyaltyTier: getTierForSpend(lifetimeSpend).name,
  };

  return BADGE_DEFINITIONS.map((def) => {
    const current = def.progress(stats);
    return { ...def, current, earned: current >= def.target };
  });
}
