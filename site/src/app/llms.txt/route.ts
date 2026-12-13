import { source } from '@/lib/source';

export const revalidate = false;

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'https://docs.japan-ai.co.jp';

export async function GET() {
  const lines: string[] = [
    '# JAPAN AI Documentation',
    '',
    '> Official user manual, developer guides, and Public API / SDK / CLI reference for JAPAN AI Studio.',
    '',
    `- Full corpus: ${SITE_URL}/llms-full.txt`,
    `- Docs MCP endpoint (Streamable HTTP JSON-RPC 2.0): ${SITE_URL}/api/mcp`,
    `- Public OpenAPI JSON: https://api.japan-ai.co.jp/api/swagger.json`,
    '',
  ];

  for (const locale of ['ja', 'en'] as const) {
    lines.push(locale === 'ja' ? '## 日本語 (Japanese)' : '## English');
    lines.push('');
    const pages = source.getPages(locale);
    for (const page of pages) {
      const mdPath =
        page.slugs.length === 0
          ? `/llms.mdx/${locale}`
          : locale === 'en'
            ? `/en/${page.slugs.join('/')}.md`
            : `/${page.slugs.join('/')}.md`;
      const desc = page.data.description ? `: ${page.data.description}` : '';
      lines.push(`- [${page.data.title}](${SITE_URL}${mdPath})${desc}`);
    }
    lines.push('');
  }

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
