import dbConnect from '@/lib/mongodb';
import RiskFlag, { RiskFlagType, RiskFlagSeverity } from '@/models/RiskFlag';

const DEDUP_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Records a fraud/risk signal against a user for admin review. This is
 * purely informational - it never blocks the action that triggered it or
 * auto-suspends anyone. An admin decides what (if anything) to do about
 * it from /admin/risk-flags.
 *
 * Deduped per user+type within a 24h window so a user who keeps
 * triggering the same rule (e.g. still mistyping their password) doesn't
 * flood the admin queue with near-identical open flags - the existing
 * open flag is just left as-is rather than creating a new one.
 *
 * Never throws - a flagging failure should never break the real feature
 * (login, signup, deposit) that called it.
 */
export async function flagUser(params: {
  userId: string | { toString(): string };
  type: RiskFlagType;
  severity: RiskFlagSeverity;
  reason: string;
  metadata?: Record<string, any>;
}): Promise<void> {
  try {
    await dbConnect();
    const userId = String(params.userId);

    const existing = await RiskFlag.findOne({
      userId,
      type: params.type,
      status: 'open',
      createdAt: { $gte: new Date(Date.now() - DEDUP_WINDOW_MS) },
    });
    if (existing) return;

    await RiskFlag.create({
      userId,
      type: params.type,
      severity: params.severity,
      reason: params.reason,
      metadata: params.metadata,
      status: 'open',
    });
  } catch (err: any) {
    console.error('flagUser failed (non-fatal):', err.message);
  }
}
