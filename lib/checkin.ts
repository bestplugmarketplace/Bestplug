import dbConnect from './mongodb';
import User from '@/models/User';
import Transaction from '@/models/Transaction';

// Daily check-in: a small wallet reward for coming back every day.
// Days 1-6 pay a little, day 7 pays more, then the streak starts again.
// Missing a day resets to day 1. Only customers who have funded their
// wallet at least once can earn (stops new-account farming).

export const CHECKIN_REWARDS = [10, 10, 10, 10, 10, 10, 100]; // ₦ for day 1..7

const lagosDay = (d = new Date()) => new Date(d.getTime() + 3600_000).toISOString().slice(0, 10); // UTC+1
const yesterday = () => lagosDay(new Date(Date.now() - 86400_000));

export async function checkinStatus(userId: string) {
  await dbConnect();
  const u = await User.findById(userId).select('checkIn').lean<any>();
  const last = u?.checkIn?.last || null;
  const today = lagosDay();
  const alive = last === today || last === yesterday();
  const streak = alive ? Number(u?.checkIn?.streak || 0) : 0;
  const doneToday = last === today;
  const nextDay = doneToday ? (streak % 7) + 1 : (streak % 7) + 1;
  const eligible = !!(await Transaction.exists({ userId, type: 'wallet_fund', status: 'success' }));
  return { streak, doneToday, nextDay, nextReward: CHECKIN_REWARDS[nextDay - 1], rewards: CHECKIN_REWARDS, eligible };
}

export async function checkIn(userId: string) {
  await dbConnect();
  if (!(await Transaction.exists({ userId, type: 'wallet_fund', status: 'success' }))) {
    return { ok: false as const, error: 'Fund your wallet once to unlock daily rewards.' };
  }
  const today = lagosDay();
  const u = await User.findById(userId).select('checkIn').lean<any>();
  if (u?.checkIn?.last === today) return { ok: false as const, error: 'Already checked in today - come back tomorrow!' };
  const prevStreak = u?.checkIn?.last === yesterday() ? Number(u?.checkIn?.streak || 0) : 0;
  const streak = prevStreak + 1;
  const day = ((streak - 1) % 7) + 1;
  const reward = CHECKIN_REWARDS[day - 1];

  // Unique reference per user per day: two taps at once can't pay twice.
  try {
    await Transaction.create({
      userId,
      type: 'checkin_bonus',
      description: `Daily check-in - day ${day} of 7`,
      amount: reward,
      status: 'success',
      reference: `checkin-${userId}-${today}`,
    });
  } catch (e: any) {
    if (e?.code === 11000) return { ok: false as const, error: 'Already checked in today - come back tomorrow!' };
    throw e;
  }
  const updated = await User.findByIdAndUpdate(
    userId,
    { $inc: { walletBalance: reward }, $set: { 'checkIn.last': today, 'checkIn.streak': streak } },
    { returnDocument: 'after' },
  )
    .select('walletBalance')
    .lean<any>();
  return { ok: true as const, day, reward, streak, newBalance: updated?.walletBalance ?? 0 };
}
