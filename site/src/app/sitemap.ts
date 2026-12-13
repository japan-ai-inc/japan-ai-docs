import type { MetadataRoute } from 'next';
import { source } from '@/lib/source';

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'https://docs.japan-ai.co.jp';

const DOMAIN_ROOTS = new Set([
  'platform',
  'agent',
  'automation',
  'studio',
  'speech',
  'developers',
]);

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [];
  const jaSet = new Set(source.getPages('ja').map((p) => p.slugs.join('/')));
  const enSet = new Set(source.getPages('en').map((p) => p.slugs.join('/')));

  for (const locale of ['ja', 'en'] as const) {
    for (const page of source.getPages(locale)) {
      const key = page.slugs.join('/');
      const isHome = page.slugs.length === 0;
      const isDomainRoot =
        page.slugs.length === 1 && DOMAIN_ROOTS.has(page.slugs[0]);
      const isReference =
        page.slugs[0] === 'developers' && page.slugs[1] === 'reference';

      const priority = isHome
        ? 1.0
        : isDomainRoot
          ? 0.9
          : isReference
            ? 0.6
            : 0.7;

      const jaUrl = isHome ? `${SITE_URL}/` : `${SITE_URL}/${key}`;
      const enUrl = isHome ? `${SITE_URL}/en` : `${SITE_URL}/en/${key}`;
      const languages: Record<string, string> = {};
      if (jaSet.has(key)) languages.ja = jaUrl;
      if (enSet.has(key)) languages.en = enUrl;

      entries.push({
        url: locale === 'en' ? enUrl : jaUrl,
        changeFrequency: isReference ? 'daily' : 'weekly',
        priority,
        alternates: { languages },
      });
    }
  }
  return entries;
}
