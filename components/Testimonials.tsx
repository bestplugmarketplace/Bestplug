'use client';
import { useEffect, useState } from 'react';

interface FeaturedReview {
  name: string;
  productName: string;
  rating: number;
  quote: string;
}

// Pulls REAL customer reviews (4+ stars, with an actual written
// comment) from the same Review data that powers marketplace product
// pages - this used to be fabricated placeholder quotes, which is
// exactly the kind of thing that should never stay live once real
// customers exist. Owns its own section heading (not just the card
// grid) so the whole section - heading included - can cleanly hide
// itself if there aren't enough real reviews yet, rather than showing
// an awkward "no reviews" message under a "What people are saying"
// header.
export default function Testimonials() {
  const [reviews, setReviews] = useState<FeaturedReview[] | null>(null);

  useEffect(() => {
    fetch('/api/reviews/featured')
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setReviews(data.reviews);
      })
      .catch(() => setReviews([]));
  }, []);

  // Still loading, or genuinely nothing to show yet - either way, no
  // section at all rather than an empty one with an orphaned heading.
  if (!reviews || reviews.length === 0) return null;

  return (
    <section id="testimonials" className="py-16 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl md:text-4xl font-bold text-gray-800 mb-2 text-center">What people are saying</h2>
        <p className="text-gray-600 text-center mb-12">Real feedback from people using BestPlugMarketplace.</p>
        <div className="grid md:grid-cols-3 gap-6">
          {reviews.slice(0, 3).map((r, idx) => (
            <div key={idx} className="card p-6">
              <p className="text-[var(--primary)] text-sm mb-2">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</p>
              <p className="text-gray-700 text-sm mb-4">&ldquo;{r.quote}&rdquo;</p>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#22c55e] to-[var(--primary-dark)] flex items-center justify-center text-white font-bold text-sm shrink-0">
                  {r.name.charAt(0)}
                </div>
                <div>
                  <p className="text-gray-800 font-semibold text-sm">{r.name}</p>
                  <p className="text-gray-500 text-xs">Verified buyer - {r.productName}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
