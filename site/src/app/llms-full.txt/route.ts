import { getLLMText, source } from '@/lib/source';

export const revalidate = false;

export async function GET() {
  // Include Japanese (primary) and English guide pages (skip raw OpenAPIPage stubs that have no static prose)
  const jaPages = source
    .getPages('ja')
    .filter((p) => p.slugs[0] !== 'reference' || p.slugs.length === 1);
  const enPages = source
    .getPages('en')
    .filter((p) => p.slugs[0] !== 'reference' || p.slugs.length === 1);

  const chunks = await Promise.all([
    ...jaPages.map((p) => getLLMText(p)),
    ...enPages.map((p) => getLLMText(p)),
  ]);

  return new Response(chunks.join('\n\n---\n\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}
