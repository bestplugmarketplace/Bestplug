'use client';
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

interface Panel {
  slug: string;
  displayName: string;
  logoUrl: string | null;
  accentColor: string;
  contactLink: string | null;
}

export default function BrandedShopLandingPage() {
  const params = useParams();
  const slug = params?.slug as string;

  const [panel, setPanel] = useState<Panel | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/panel/${slug}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success) setPanel(data.panel);
        else setNotFound(true);
      })
      .catch(() => setNotFound(true));

    setLoggedIn(!!localStorage.getItem('token'));
  }, [slug]);

  if (notFound) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-5xl mb-3">🔍</p>
          <p className="text-gray-700 font-semibold">This panel doesn't exist or isn't active.</p>
          <Link href="/" className="text-[var(--primary)] text-sm font-semibold hover:underline mt-2 inline-block">
            Go to BestPlugMarketplace →
          </Link>
        </div>
      </div>
    );
  }

  if (!panel) {
    return <div className="min-h-screen bg-gray-50 flex items-center justify-center text-gray-400">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="text-white py-12 px-4 text-center" style={{ backgroundColor: panel.accentColor }}>
        {panel.logoUrl ? (
          <img src={panel.logoUrl} alt={panel.displayName} className="h-16 w-16 object-cover rounded-2xl mx-auto mb-4 border-2 border-white/50" />
        ) : (
          <div className="h-16 w-16 rounded-2xl bg-white/20 mx-auto mb-4 flex items-center justify-center text-2xl font-bold">
            {panel.displayName.charAt(0).toUpperCase()}
          </div>
        )}
        <h1 className="text-2xl md:text-3xl font-bold mb-1">{panel.displayName}</h1>
        <p className="text-white/80 text-sm">Virtual numbers, SMM, accounts &amp; more</p>
      </div>

      <div className="max-w-md mx-auto p-6">
        {loggedIn ? (
          <div className="space-y-3">
            <Link href="/numbers" className="block card p-4 text-center font-semibold text-gray-800 hover:shadow-md transition-shadow">
              📱 Browse Virtual Numbers
            </Link>
            <Link href="/smm" className="block card p-4 text-center font-semibold text-gray-800 hover:shadow-md transition-shadow">
              🚀 Browse SMM Services
            </Link>
            <Link href="/catalog" className="block card p-4 text-center font-semibold text-gray-800 hover:shadow-md transition-shadow">
              🗃️ Browse Catalog
            </Link>
            <Link href="/accounts" className="block card p-4 text-center font-semibold text-gray-800 hover:shadow-md transition-shadow">
              📧 Browse Accounts
            </Link>
            {panel.contactLink && (
              <a
                href={panel.contactLink}
                target="_blank"
                rel="noopener noreferrer"
                className="block card p-4 text-center font-semibold text-gray-800 hover:shadow-md transition-shadow"
              >
                💬 Contact {panel.displayName}
              </a>
            )}
            <Link href="/dashboard" className="block text-center text-sm text-gray-500 hover:underline mt-4">
              Go to Dashboard →
            </Link>
          </div>
        ) : (
          <div className="card p-6 text-center">
            <p className="text-gray-600 text-sm mb-4">Create an account or log in to see pricing and start ordering.</p>
            <Link
              href={`/register?panel=${panel.slug}`}
              className="block w-full py-3 rounded-lg text-white font-semibold mb-3"
              style={{ backgroundColor: panel.accentColor }}
            >
              Create Account
            </Link>
            <Link href="/login" className="block w-full py-3 rounded-lg border border-gray-200 text-gray-700 font-semibold">
              Log In
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
