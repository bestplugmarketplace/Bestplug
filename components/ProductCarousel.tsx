'use client';
import { useRef } from 'react';
import Link from 'next/link';

interface CarouselProduct {
  id: string;
  name: string;
  category?: string;
  price: number;
  href: string;
}

interface ProductCarouselProps {
  title: string;
  products: CarouselProduct[];
  format?: (ngnAmount: number) => string;
}

export default function ProductCarousel({ title, products, format }: ProductCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const scrollBy = (amount: number) => {
    scrollerRef.current?.scrollBy({ left: amount, behavior: 'smooth' });
  };

  if (products.length === 0) return null;

  return (
    <section className="py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-bold text-gray-800">{title}</h3>
          {/* Arrow buttons are a mouse/desktop affordance - on mobile the
              row is swipeable directly via native scroll-snap, so these
              are hidden there to avoid cluttering a touch interface that
              doesn't need them. */}
          <div className="hidden md:flex gap-2">
            <button
              onClick={() => scrollBy(-320)}
              aria-label="Scroll left"
              className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center hover:border-[var(--primary)] hover:text-[var(--primary)] transition-colors"
            >
              ←
            </button>
            <button
              onClick={() => scrollBy(320)}
              aria-label="Scroll right"
              className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center hover:border-[var(--primary)] hover:text-[var(--primary)] transition-colors"
            >
              →
            </button>
          </div>
        </div>

        <div
          ref={scrollerRef}
          className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {products.map((product) => (
            <Link
              key={product.id}
              href={product.href}
              className="card p-5 shrink-0 w-[220px] snap-start hover:border-[var(--primary)] border-2 border-transparent transition-all"
            >
              {product.category && (
                <span className="inline-block text-xs font-semibold text-[var(--primary)] bg-primary-50 px-2 py-1 rounded-full mb-2">
                  {product.category}
                </span>
              )}
              <h4 className="font-bold text-gray-800 mb-2 line-clamp-2">{product.name}</h4>
              <p className="text-lg font-bold text-[var(--primary)]">
                {format ? format(product.price) : `₦${product.price.toLocaleString()}`}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
