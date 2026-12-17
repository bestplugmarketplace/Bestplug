import { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/brand';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api', '/dashboard', '/cart', '/orders', '/settings'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
