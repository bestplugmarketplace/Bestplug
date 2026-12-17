'use client';
import { useWishlist } from '@/lib/wishlistContext';

interface WishlistButtonProps {
  productId: string;
  type: 'account' | 'catalog' | 'smm';
  name: string;
  category?: string;
  price?: number;
  className?: string;
}

export default function WishlistButton({ productId, type, name, category, price, className = '' }: WishlistButtonProps) {
  const { isFavorited, toggle } = useWishlist();
  const favorited = isFavorited(productId, type);

  const handleClick = (e: React.MouseEvent) => {
    // Cards are often wrapped in a <Link> (whole card is clickable) - a
    // heart click inside one must never also trigger navigation.
    e.preventDefault();
    e.stopPropagation();

    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    if (!token) {
      window.location.href = '/login';
      return;
    }

    toggle({ productId, type, name, category, price });
  };

  return (
    <button
      onClick={handleClick}
      aria-label={favorited ? 'Remove from wishlist' : 'Add to wishlist'}
      aria-pressed={favorited}
      className={`w-8 h-8 rounded-full flex items-center justify-center transition-all hover:scale-110 ${
        favorited ? 'bg-red-50' : 'bg-white/80 hover:bg-white'
      } ${className}`}
    >
      <span className={`text-lg ${favorited ? '' : 'grayscale opacity-60'}`}>{favorited ? '❤️' : '🤍'}</span>
    </button>
  );
}
