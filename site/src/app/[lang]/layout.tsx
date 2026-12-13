import type { Metadata } from 'next';
import { Noto_Sans_JP, Roboto_Mono } from 'next/font/google';
import { notFound } from 'next/navigation';
import { Analytics } from '@vercel/analytics/next';
import { RootProvider } from 'fumadocs-ui/provider/next';
import { i18nProvider } from 'fumadocs-ui/i18n';
import { DocsLayout } from 'fumadocs-ui/layouts/docs';
import { i18n } from '@/lib/i18n';
import { baseOptions, translations } from '@/lib/layout.shared';
import { source } from '@/lib/source';
import '../globals.css';

const notoSans = Noto_Sans_JP({
  weight: ['400', '500', '700'],
  variable: '--font-noto-sans-jp',
  display: 'swap',
  preload: false,
});

const robotoMono = Roboto_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-roboto-mono',
  display: 'swap',
});

export function generateStaticParams() {
  return i18n.languages.map((lang) => ({ lang }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://docs.japan-ai.co.jp';
  const isJa = lang !== 'en';
  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: isJa ? 'JAPAN AI ドキュメント' : 'JAPAN AI Documentation',
      template: isJa ? '%s | JAPAN AI Docs' : '%s | JAPAN AI Docs',
    },
    description: isJa
      ? 'JAPAN AI プラットフォーム公式ドキュメント（Platform・Agent・Workflow & Tasks・Studio・Speech・Developers）。'
      : 'Official documentation for JAPAN AI — Platform, Agent, Workflow & Tasks, Studio, Speech, and Developers.',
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

  return (
    <html
      lang={lang}
      className={`${notoSans.variable} ${robotoMono.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col">
        <RootProvider i18n={i18nProvider(translations, lang)}>
          <DocsLayout
            {...baseOptions(lang)}
            tabMode="top"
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
