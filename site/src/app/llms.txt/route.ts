import { source } from '@/lib/source';

export const revalidate = false;

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'https://docs.japan-ai.co.jp';

const DOMAIN_ORDER = [
  { key: '', ja: 'ホーム', en: 'Home' },
  { key: 'platform', ja: 'Platform（プラットフォーム基盤）', en: 'Platform' },
  { key: 'agent', ja: 'Agent（エージェント）', en: 'Agent' },
  { key: 'automation', ja: 'Workflow & Tasks（ワークフロー・定期タスク）', en: 'Workflow & Tasks' },
  { key: 'studio', ja: 'Studio', en: 'Studio' },
  { key: 'speech', ja: 'Speech（音声・議事録）', en: 'Speech' },
  { key: 'developers', ja: 'Developers（開発者ガイド・API / SDK / CLI）', en: 'Developers' },
] as const;

function truncate(text: string | undefined, max = 120): string {
  if (!text) return '';
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export async function GET() {
  const lines: string[] = [
    '# JAPAN AI Documentation',
    '',
    '> Official documentation for the JAPAN AI platform — Platform, Agent, Workflow & Tasks, Studio, Speech, and Developers (SDK, CLI, Public OpenAPI, and Docs MCP).',
    '',
    `- Full Markdown corpus: ${SITE_URL}/llms-full.txt`,
    `- Docs MCP endpoint (Streamable HTTP JSON-RPC 2.0): ${SITE_URL}/api/mcp`,
    `- Public OpenAPI JSON: https://api.japan-ai.co.jp/api/swagger.json`,
    `- Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ];

  for (const locale of ['ja', 'en'] as const) {
    lines.push(locale === 'ja' ? '## 日本語 (Japanese)' : '## English');
    lines.push('');

    const pages = source.getPages(locale);
    const grouped = new Map<string, typeof pages>();
    for (const d of DOMAIN_ORDER) grouped.set(d.key, []);

    for (const page of pages) {
      const bucket = page.slugs.length === 0 ? '' : page.slugs[0];
      if (!grouped.has(bucket)) grouped.set(bucket, []);
      grouped.get(bucket)!.push(page);
    }

    for (const domain of DOMAIN_ORDER) {
      const items = grouped.get(domain.key) || [];
      if (items.length === 0) continue;
      lines.push(`### ${locale === 'ja' ? domain.ja : domain.en}`);
      lines.push('');
      for (const page of items) {
        const mdPath =
          page.slugs.length === 0
            ? `/llms.mdx/${locale}`
            : locale === 'en'
              ? `/en/${page.slugs.join('/')}.md`
              : `/${page.slugs.join('/')}.md`;
        const desc = truncate(page.data.description, 120);
        lines.push(
          desc
            ? `- [${page.data.title}](${SITE_URL}${mdPath}): ${desc}`
            : `- [${page.data.title}](${SITE_URL}${mdPath})`
        );
      }
      lines.push('');
    }
  }

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
