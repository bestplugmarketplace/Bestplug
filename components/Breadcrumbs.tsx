import Link from 'next/link';

interface Crumb {
  label: string;
  href?: string; // omit on the last item - it's the current page, not a link
}

export default function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1 text-sm mb-4">
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1">
          {item.href ? (
            <Link href={item.href} className="text-gray-500 hover:text-[var(--primary)] transition-colors">
              {item.label}
            </Link>
          ) : (
            <span className="text-gray-700 font-semibold">{item.label}</span>
          )}
          {i < items.length - 1 && <span className="text-gray-300">›</span>}
        </span>
      ))}
    </nav>
  );
}
