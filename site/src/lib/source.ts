import { defineDocs } from 'fumadocs-mdx/macro';
import { type InferPageType, loader } from 'fumadocs-core/source';
import { i18n } from '@/lib/i18n';
import { openapi } from '@/lib/openapi';

export const docs = defineDocs({
  dir: '../content',
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
  },
});

export const source = loader({
  baseUrl: '/',
  i18n,
  source: docs.toFumadocsSource(),
  plugins: [openapi.loaderPlugin()],
});

export type DocsPage = InferPageType<typeof source>;

export async function getLLMText(page: DocsPage): Promise<string> {
  const processed = await page.data.getText('processed');
  const title = page.data.title;
  const description = page.data.description ? `\n\n> ${page.data.description}` : '';
  return `# ${title} (${page.url})${description}\n\n${processed}`;
}
