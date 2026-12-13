import { NextResponse, type NextRequest } from 'next/server';
import { createI18nMiddleware } from 'fumadocs-core/i18n/middleware';
import { isMarkdownPreferred } from 'fumadocs-core/negotiation';
import { i18n } from '@/lib/i18n';

const i18nMiddleware = createI18nMiddleware(i18n);

function toMarkdownTarget(pathname: string): string {
  const withoutExt = pathname.replace(/\.md$/i, '');
  const isEn = withoutExt === '/en' || withoutExt.startsWith('/en/');
  const isJa = withoutExt === '/ja' || withoutExt.startsWith('/ja/');
  const locale = isEn ? 'en' : 'ja';
  const stripped = isEn
    ? withoutExt.replace(/^\/en\/?/, '')
    : isJa
      ? withoutExt.replace(/^\/ja\/?/, '')
      : withoutExt.replace(/^\//, '');
  return stripped ? `/llms.mdx/${locale}/${stripped}` : `/llms.mdx/${locale}`;
}

export default function proxy(
  request: NextRequest,
  event: Parameters<typeof i18nMiddleware>[1]
) {
  const { pathname } = request.nextUrl;

  if (
    !pathname.startsWith('/api') &&
    !pathname.startsWith('/llms') &&
    pathname.endsWith('.md')
  ) {
    return NextResponse.rewrite(new URL(toMarkdownTarget(pathname), request.nextUrl));
  }

  if (
    isMarkdownPreferred(request) &&
    !pathname.startsWith('/api') &&
    !pathname.startsWith('/llms') &&
    !/\.(txt|ico|svg|png|jpg|webp|css|js)$/i.test(pathname)
  ) {
    return NextResponse.rewrite(new URL(toMarkdownTarget(pathname), request.nextUrl), {
      headers: { Vary: 'Accept' },
    });
  }

  return i18nMiddleware(request, event);
}

export const config = {
  matcher: [
    '/((?!api|_next/static|_next/image|brand|favicon.ico|icon.svg|apple-icon.png|llms.txt|llms-full.txt|llms.mdx|robots.txt|sitemap.xml).*)',
  ],
};
