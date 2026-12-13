import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
} from 'fumadocs-ui/layouts/docs/page';
import { source } from '@/lib/source';
import { openapi } from '@/lib/openapi';
import { getMDXComponents } from '@/components/mdx-components';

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
  const markdownUrl =
    page.slugs.length === 0
      ? `/llms.mdx/${lang}`
      : lang === 'en'
        ? `/en/${page.slugs.join('/')}.md`
        : `/${page.slugs.join('/')}.md`;

  return (
    <DocsPage toc={loaded.toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-fd-border pb-4 text-xs text-fd-muted-foreground">
        <a
          href={markdownUrl}
          className="inline-flex items-center gap-1 rounded-md border border-fd-border px-2.5 py-1 font-mono transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
        >
          {lang === 'ja' ? 'Markdown で表示' : 'View as Markdown'}
        </a>
        <a
          href="/llms.txt"
          className="inline-flex items-center gap-1 rounded-md border border-fd-border px-2.5 py-1 font-mono transition-colors hover:bg-fd-accent hover:text-fd-accent-foreground"
        >
          llms.txt
        </a>
      </div>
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

  return {
    title: page.data.title,
    description: page.data.description,
  };
}
