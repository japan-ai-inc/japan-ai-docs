import type { Metadata } from 'next';
import { Noto_Sans_JP, Roboto_Mono } from 'next/font/google';
import { notFound } from 'next/navigation';
import { RootProvider } from 'fumadocs-ui/provider/next';
import { DocsLayout } from 'fumadocs-ui/layouts/notebook';
import { i18nProvider } from 'fumadocs-ui/i18n';
import { Analytics } from '@vercel/analytics/next';
import { i18n } from '@/lib/i18n';
import { baseOptions, domainTabs, translations } from '@/lib/layout.shared';
import { source } from '@/lib/source';
import '../globals.css';

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'https://docs.japan-ai.co.jp';

const notoSans = Noto_Sans_JP({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-noto-sans-jp',
  display: 'swap',
});

const robotoMono = Roboto_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-roboto-mono',
  display: 'swap',
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const isJa = lang === 'ja';
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      template: '%s | JAPAN AI Docs',
      default: isJa
        ? 'JAPAN AI Docs — 公式ドキュメント'
        : 'JAPAN AI Docs — Official Documentation',
    },
    description: isJa
      ? 'JAPAN AI プラットフォーム公式ドキュメント（Platform・Agent・Workflow & Tasks・Studio・Speech・Developers）。'
      : 'Official documentation for JAPAN AI — Platform, Agent, Workflow & Tasks, Studio, Speech, and Developers.',
    openGraph: {
      siteName: 'JAPAN AI Docs',
      locale: isJa ? 'ja_JP' : 'en_US',
      alternateLocale: isJa ? ['en_US'] : ['ja_JP'],
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function LangLayout({
  params,
  children,
}: {
  params: Promise<{ lang: string }>;
  children: React.ReactNode;
}) {
  const { lang } = await params;
  if (!i18n.languages.includes(lang as (typeof i18n.languages)[number])) {
    notFound();
  }

  const options = baseOptions(lang);

  return (
    <html
      lang={lang}
      className={`${notoSans.variable} ${robotoMono.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col">
        <RootProvider i18n={i18nProvider(translations, lang)}>
          <DocsLayout
            {...options}
            nav={{ ...options.nav, mode: 'top' }}
            tabMode="navbar"
            tabs={domainTabs(lang)}
            tree={source.getPageTree(lang)}
          >
            {children}
          </DocsLayout>
        </RootProvider>
        <Analytics />
      </body>
    </html>
  );
}
