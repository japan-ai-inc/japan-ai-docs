import type { MetadataRoute } from 'next';
import { source } from '@/lib/source';

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'https://docs.japan-ai.co.jp';

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];
  for (const locale of ['ja', 'en'] as const) {
    for (const page of source.getPages(locale)) {
      entries.push({
        url: `${SITE_URL}${page.url}`,
        changeFrequency: 'weekly',
        priority: page.slugs.length === 0 ? 1.0 : 0.7,
      });
    }
  }
  return entries;
}
