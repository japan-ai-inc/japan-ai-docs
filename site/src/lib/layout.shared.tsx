import { i18n } from '@/lib/i18n';
import { uiTranslations } from 'fumadocs-ui/i18n';
import { openapiTranslations } from 'fumadocs-openapi/i18n';
import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';

export const translations = i18n
  .translations()
  .extend(uiTranslations())
  .extend(openapiTranslations())
  .add({
    ja: {
      displayName: '日本語',
      'Search(search trigger)': 'ドキュメントを検索',
      'Search(search dialog)': 'ドキュメントを検索...',
      'No results found(search dialog)': '該当するページが見つかりません',
      'On this page(table of contents)': 'このページの内容',
      'Next Page(pagination)': '次のページ',
      'Previous Page(pagination)': '前のページ',
      'Choose a language(language switcher)': '言語を選択',
      'Toggle Theme(theme switcher)(aria-label)': 'テーマを切り替え',
      'Copy Markdown(page actions)': 'Markdown をコピー',
      'View as Markdown(page actions)': 'Markdown で表示',
    },
    en: {
      displayName: 'English',
    },
  });

function BrandLogo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element -- official brand SVG */}
      <img
        src="/brand/japan-ai-horizontal.svg"
        alt="JAPAN AI"
        width={96}
        height={20}
        className="h-5 w-auto dark:hidden"
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- official brand SVG */}
      <img
        src="/brand/japan-ai-horizontal-white.svg"
        alt="JAPAN AI"
        width={96}
        height={20}
        className="hidden h-5 w-auto dark:block"
      />
      <span className="border-l border-fd-border pl-2.5 font-mono text-xs font-medium tracking-wider text-fd-muted-foreground">
        Docs
      </span>
    </span>
  );
}

export function baseOptions(locale: string): BaseLayoutProps {
  const prefix = locale === 'en' ? '/en' : '';
  return {
    i18n,
    nav: {
      title: <BrandLogo />,
      url: prefix || '/',
    },
    links: [
      {
        text: locale === 'ja' ? 'API リファレンス' : 'API Reference',
        url: `${prefix}/developers/reference`,
      },
      {
        text: 'Docs MCP',
        url: `${prefix}/developers/mcp-and-ai`,
      },
      {
        text: 'llms.txt',
        url: '/llms.txt',
        external: true,
      },
      {
        text: 'Engineering',
        url: 'https://engineering.japan-ai.co.jp/',
        external: true,
      },
    ],
  };
}
