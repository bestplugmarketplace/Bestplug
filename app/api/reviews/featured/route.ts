import { NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import Review from '@/models/Review';
import CatalogProduct from '@/models/CatalogProduct';
import User from '@/models/User';
import StoreReview from '@/models/StoreReview';

export const dynamic = 'force-dynamic';

// Public, unauthenticated - powers the homepage testimonials section
// with REAL customer reviews instead of the fabricated placeholder
// quotes that used to live there. Same masking approach as product
// review pages (first name + last initial), so this stays genuinely
// public without publishing anyone's full name.
function maskName(name: string): string {
  const parts = (name || 'User').trim().split(/\s+/);
  const first = parts[0] || 'User';
  return parts.length > 1 ? `${first} ${parts[1][0].toUpperCase()}.` : first;
}

const UNSAFE_QUOTE = /https?:\/\/|www\.|\.(com|ng|net|org|store|app|io|me)\b|@\w{3,}|\d{7,}/i;

export async function GET() {
  await dbConnect();

  // 4+ star reviews only, with an actual written comment (a bare star
  // rating with no text doesn't make a good testimonial quote), most
  // recent first.
  const [reviews, storeRaw] = await Promise.all([
    Review.find({ rating: { $gte: 4 }, comment: { $ne: '' } }).sort({ createdAt: -1 }).limit(9).lean(),
    StoreReview.find({ rating: { $gte: 4 }, hidden: { $ne: true }, comment: { $ne: '' } })
      .sort({ updatedAt: -1 })
      .limit(30)
      .lean(),
  ]);

  // Store ratings are shown without manual approval, so only quote ones that
  // read like a real sentence and carry no links, handles or phone numbers.
  const storeReviews = (storeRaw as any[]).filter(
    (r) => r.comment.trim().length >= 15 && !UNSAFE_QUOTE.test(r.comment)
  );

  if (reviews.length === 0 && storeReviews.length === 0) {
    return NextResponse.json({ success: true, reviews: [] });
  }

  const productIds = [...new Set(reviews.map((r: any) => String(r.productId)))];
  const userIds = [...new Set([...reviews, ...storeReviews].map((r: any) => String(r.userId)))];

  const [products, users] = await Promise.all([
    CatalogProduct.find({ _id: { $in: productIds } }).select('name').lean(),
    User.find({ _id: { $in: userIds } }).select('name').lean(),
  ]);

  const productMap: Record<string, string> = {};
  for (const p of products as any[]) productMap[String(p._id)] = p.name;
  const userMap: Record<string, string> = {};
  for (const u of users as any[]) userMap[String(u._id)] = u.name;

  const featured = [
    ...storeReviews.map((r: any) => ({
      name: maskName(userMap[String(r.userId)] || 'User'),
      productName: 'BestPlugMarketplace order',
      rating: r.rating,
      quote: r.comment.trim(),
      at: new Date(r.updatedAt).getTime(),
    })),
    ...reviews.map((r: any) => ({
      name: maskName(userMap[String(r.userId)] || 'User'),
      productName: productMap[String(r.productId)] || 'a product',
      rating: r.rating,
      quote: r.comment,
      at: new Date(r.createdAt).getTime(),
    })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, 9)
    .map(({ at, ...rest }) => rest);

  return NextResponse.json({ success: true, reviews: featured });
}
