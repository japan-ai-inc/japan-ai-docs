import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
} from 'fumadocs-ui/layouts/notebook/page';
import { source } from '@/lib/source';
import { openapi } from '@/lib/openapi';
import { getMDXComponents } from '@/components/mdx-components';
import { PageActions } from '@/components/page-actions';

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'https://docs.japan-ai.co.jp';

const DOMAIN_LABELS: Record<string, { ja: string; en: string }> = {
  platform: { ja: 'Platform', en: 'Platform' },
  agent: { ja: 'Agent', en: 'Agent' },
  automation: { ja: 'Workflow & Tasks', en: 'Workflow & Tasks' },
  studio: { ja: 'Studio', en: 'Studio' },
  speech: { ja: 'Speech', en: 'Speech' },
  developers: { ja: 'Developers', en: 'Developers' },
};

function getCanonicalUrls(slugs: string[]) {
  const jaPath = slugs.length === 0 ? '/' : `/${slugs.join('/')}`;
  const enPath = slugs.length === 0 ? '/en' : `/en/${slugs.join('/')}`;
  return {
    jaUrl: `${SITE_URL}${jaPath}`,
    enUrl: `${SITE_URL}${enPath}`,
  };
}

function getMarkdownPath(lang: string, slugs: string[]) {
  if (slugs.length === 0) return `/llms.mdx/${lang}`;
  return lang === 'en'
    ? `/en/${slugs.join('/')}.md`
    : `/${slugs.join('/')}.md`;
}

function buildJsonLd(
  lang: string,
  slugs: string[],
  title: string,
  description: string | undefined,
  canonicalUrl: string
) {
  const isJa = lang === 'ja';
  const homeUrl = isJa ? `${SITE_URL}/` : `${SITE_URL}/en`;
  const publisher = {
    '@type': 'Organization',
    name: 'JAPAN AI株式会社',
    alternateName: 'JAPAN AI Inc.',
    url: 'https://japan-ai.co.jp/',
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_URL}/apple-icon.png`,
    },
  };

  if (slugs.length === 0) {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        publisher,
        {
          '@type': 'WebSite',
          name: 'JAPAN AI Docs',
          url: homeUrl,
          inLanguage: isJa ? 'ja-JP' : 'en-US',
          description,
          publisher,
          potentialAction: {
            '@type': 'SearchAction',
            target: `${SITE_URL}/api/search?query={search_term_string}&locale=${lang}`,
            'query-input': 'required name=search_term_string',
          },
        },
      ],
    };
  }

  const domainKey = slugs[0];
  const domainLabel =
    DOMAIN_LABELS[domainKey]?.[isJa ? 'ja' : 'en'] || domainKey;
  const domainUrl = isJa
    ? `${SITE_URL}/${domainKey}`
    : `${SITE_URL}/en/${domainKey}`;

  const breadcrumbItems: Array<{
    '@type': 'ListItem';
    position: number;
    name: string;
    item: string;
  }> = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'JAPAN AI Docs',
      item: homeUrl,
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: domainLabel,
      item: domainUrl,
    },
  ];

  if (slugs.length > 1) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: title,
      item: canonicalUrl,
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'TechArticle',
        headline: title,
        description,
        url: canonicalUrl,
        inLanguage: isJa ? 'ja-JP' : 'en-US',
        author: publisher,
        publisher,
        isPartOf: {
          '@type': 'WebSite',
          name: 'JAPAN AI Docs',
          url: homeUrl,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbItems,
      },
    ],
  };
}

export default async function Page({
  params,
}: {
  params: Promise<{ lang: string; slug?: string[] }>;
}) {
  const { lang, slug } = await params;
  const page = source.getPage(slug, lang);
  if (!page) notFound();

  const loaded = await page.data.load();
  const MDX = loaded.body;
  const preloadedData = await openapi.preloadOpenAPIPage(page);
  const markdownUrl = getMarkdownPath(lang, page.slugs);
  const { jaUrl, enUrl } = getCanonicalUrls(page.slugs);
  const canonicalUrl = lang === 'en' ? enUrl : jaUrl;
  const jsonLd = buildJsonLd(
    lang,
    page.slugs,
    page.data.title,
    page.data.description,
    canonicalUrl
  );

  return (
    <DocsPage toc={loaded.toc} full={page.data.full}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <PageActions markdownUrl={markdownUrl} lang={lang} />
      <DocsBody>
        <MDX components={getMDXComponents(undefined, preloadedData.preloaded)} />
      </DocsBody>
    </DocsPage>
  );
}

export async function generateStaticParams() {
  return source.generateParams('slug', 'lang');
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string; slug?: string[] }>;
}): Promise<Metadata> {
  const { lang, slug } = await params;
  const page = source.getPage(slug, lang);
  if (!page) notFound();

  const isJa = lang === 'ja';
  const isHome = page.slugs.length === 0;
  const { jaUrl, enUrl } = getCanonicalUrls(page.slugs);
  const canonicalUrl = isJa ? jaUrl : enUrl;
  const markdownUrl = `${SITE_URL}${getMarkdownPath(lang, page.slugs)}`;

  const domainKey = page.slugs[0];
  const sectionLabel = domainKey
    ? DOMAIN_LABELS[domainKey]?.[isJa ? 'ja' : 'en'] || domainKey
    : 'Documentation';

  const ogParams = new URLSearchParams({
    title: page.data.title,
    section: sectionLabel,
    lang,
  });
  const ogImageUrl = `${SITE_URL}/api/og?${ogParams.toString()}`;

  const hasJa = Boolean(source.getPage(page.slugs, 'ja'));
  const hasEn = Boolean(source.getPage(page.slugs, 'en'));
  const languages: Record<string, string> = {};
  if (hasJa) {
    languages.ja = jaUrl;
    languages['x-default'] = jaUrl;
  }
  if (hasEn) {
    languages.en = enUrl;
  }

  return {
    title: isHome
      ? {
          absolute: isJa
            ? 'JAPAN AI Docs — 公式ドキュメント'
            : 'JAPAN AI Docs — Official Documentation',
        }
      : page.data.title,
    description: page.data.description,
    alternates: {
      canonical: canonicalUrl,
      languages,
      types: {
        'text/markdown': markdownUrl,
      },
    },
    openGraph: {
      title: isHome ? 'JAPAN AI Docs' : `${page.data.title} | JAPAN AI Docs`,
      description: page.data.description,
      url: canonicalUrl,
      type: isHome ? 'website' : 'article',
      siteName: 'JAPAN AI Docs',
      locale: isJa ? 'ja_JP' : 'en_US',
      alternateLocale: isJa ? ['en_US'] : ['ja_JP'],
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: page.data.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: isHome ? 'JAPAN AI Docs' : `${page.data.title} | JAPAN AI Docs`,
      description: page.data.description,
      images: [ogImageUrl],
    },
  };
}
