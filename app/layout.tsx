import type { Metadata } from "next";
import { headers } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import BottomNav from "@/components/BottomNav";
import DeferredWidgets from "@/components/DeferredWidgets";
import SessionGuard from "@/components/SessionGuard";
import Footer from "@/components/Footer";
import AnnouncementBanner from "@/components/AnnouncementBanner";
import PromoBanner from "@/components/PromoBanner";
import ReferralBanner from "@/components/ReferralBanner";
import CooldownBanner from "@/components/CooldownBanner";
import { SidebarProvider } from "@/lib/sidebarContext";
import { WishlistProvider } from "@/lib/wishlistContext";
import { RecentlyViewedProvider } from "@/lib/recentlyViewedContext";
import { ThemeProvider } from "@/lib/themeContext";
import { CurrencyProvider } from "@/lib/currencyContext";
import { BrandingProvider } from "@/lib/brandingContext";
import dbConnect from "@/lib/mongodb";
import User from "@/models/User";
import { isOwnHost } from "@/lib/ownHosts";
import { Analytics } from "@vercel/analytics/react";
import { SITE_URL } from '@/lib/brand';

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});


const DEFAULT_METADATA: Metadata = {
  title: "BestPlugMarketplace - Virtual Numbers, SMM & Accounts",
  description: "One wallet for virtual numbers, social media growth, and verified accounts.",
  metadataBase: new URL(SITE_URL),
  openGraph: {
    title: "BestPlugMarketplace - Virtual Numbers, SMM & Accounts",
    description: "One wallet for virtual numbers, social media growth, and verified accounts.",
    url: SITE_URL,
    siteName: "BestPlugMarketplace",
    images: [{ url: "/logo-full.png", width: 800, height: 804 }],
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "BestPlugMarketplace - Virtual Numbers, SMM & Accounts",
    description: "One wallet for virtual numbers, social media growth, and verified accounts.",
    images: ["/logo-full.png"],
  },
};

// Runs server-side on every page load - this is what makes the browser
// tab title (and search-engine/social-share previews) show a panel
// owner's own brand name instead of ours, on their connected custom
// domain. The Navbar's own branding fetch (client-side, via
// /api/panel/branding) handles the logo shown IN the page; this handles
// everything OUTSIDE the page itself - including what shows when a
// panel's OWN link gets shared on WhatsApp/X/Telegram, which only a
// server component can set correctly.
export async function generateMetadata(): Promise<Metadata> {
  try {
    const headersList = await headers();
    const host = headersList.get("x-forwarded-host") || headersList.get("host") || "";

    // Skips the DB lookup entirely for the overwhelming majority of
    // traffic (this site's own domain) - previously this ran on EVERY
    // page load for EVERY visitor regardless of host, which was a real,
    // avoidable driver of Vercel's Fluid Active CPU usage.
    if (isOwnHost(host)) return DEFAULT_METADATA;

    await dbConnect();
    const owner = await User.findOne({
      "panelOwner.customDomain": host,
      "panelOwner.customDomainStatus": "connected",
    }).select("panelOwner.displayName panelOwner.logoUrl panelOwner.slug");

    if (owner?.panelOwner?.displayName) {
      const { displayName, logoUrl, slug } = owner.panelOwner;
      const description = `Virtual numbers, SMM, accounts & more - all in one wallet.`;
      // A data-URI logo (how panel owners upload theirs) can't be used
      // directly as a social-share image - those platforms fetch the
      // image URL themselves and can't accept an inline data URI. The
      // /api/panel/[slug]/logo route decodes and re-serves it as a real
      // fetchable image, so this only falls back to our own default
      // image if they haven't uploaded a logo at all.
      const ogImage = logoUrl ? `https://${host}/api/panel/${slug}/logo` : DEFAULT_METADATA.openGraph!.images;
      return {
        title: displayName,
        description,
        openGraph: {
          title: displayName,
          description,
          siteName: displayName,
          images: Array.isArray(ogImage) ? ogImage : [{ url: ogImage as string }],
          type: "website",
        },
        twitter: {
          card: "summary",
          title: displayName,
          description,
          images: logoUrl ? [`https://${host}/api/panel/${slug}/logo`] : (DEFAULT_METADATA.twitter as any)?.images,
        },
      };
    }
  } catch (err) {
    // Same defensive-by-design approach as middleware.ts - a DB hiccup
    // here should never break page rendering, just fall back to our own
    // default branding for that one request.
    console.error("generateMetadata panel lookup failed:", err);
  }

  return DEFAULT_METADATA;
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* Runs before hydration/paint so the theme is correct on first
            render - without this, the page would flash light mode for a
            moment even for someone who has dark mode saved. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');var d=t?t==='dark':true;if(d)document.documentElement.classList.add('dark');}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-white dark:bg-gray-900 transition-colors">
        <ThemeProvider>
        <BrandingProvider>
        <CurrencyProvider>
        <SidebarProvider>
          <WishlistProvider>
          <RecentlyViewedProvider>
          <SessionGuard />
          <CooldownBanner />
          <PromoBanner />
          <AnnouncementBanner />
          <ReferralBanner />
          <div className="pb-16 md:pb-0 flex flex-col min-h-full">
            <div className="flex-1">{children}</div>
            <Footer />
          </div>
          <BottomNav />
          <DeferredWidgets />
          </RecentlyViewedProvider>
          </WishlistProvider>
        </SidebarProvider>
        </CurrencyProvider>
        </BrandingProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
