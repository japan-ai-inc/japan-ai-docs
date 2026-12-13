import fs from 'node:fs';
import { getLLMText, source } from '@/lib/source';
import { OPENAPI_SCHEMA_PATH } from '@/lib/openapi';

export const runtime = 'nodejs';

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'https://docs.japan-ai.co.jp';

const SERVER_INFO = {
  name: 'japan-ai-docs',
  version: '1.0.0',
};

const PROTOCOL_VERSION = '2025-03-26';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id',
};

const TOOLS = [
  {
    name: 'list_docs',
    description:
      'List JAPAN AI documentation pages (guides, SDK, CLI, and OpenAPI reference) with titles, descriptions, and URLs.',
    inputSchema: {
      type: 'object',
      properties: {
        locale: {
          type: 'string',
          enum: ['ja', 'en'],
          description: 'Documentation language (default: ja).',
        },
        section: {
          type: 'string',
          description:
            'Optional top-level section filter (e.g. getting-started, use, build, development, cli, api, reference, troubleshooting).',
        },
      },
    },
  },
  {
    name: 'search_docs',
    description:
      'Search JAPAN AI documentation pages by keyword across titles, descriptions, and Markdown content.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search keywords (space-separated).',
        },
        locale: {
          type: 'string',
          enum: ['ja', 'en'],
          description: 'Documentation language (default: ja).',
        },
        limit: {
          type: 'number',
          description: 'Maximum results to return (1-20, default: 8).',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_doc',
    description:
      'Fetch the full Markdown content of a specific JAPAN AI documentation page by path or slug (e.g. "getting-started/studio-overview" or "/en/reference/sdk").',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Document path or slug.',
        },
        locale: {
          type: 'string',
          enum: ['ja', 'en'],
          description:
            'Documentation language (inferred from /en prefix if omitted; default: ja).',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'list_api_endpoints',
    description:
      'Search and list JAPAN AI Public API endpoints from the live OpenAPI schema (method, path, tag, summary, and docs URL).',
    inputSchema: {
      type: 'object',
      properties: {
        tag: {
          type: 'string',
          description: 'Optional OpenAPI tag filter (case-insensitive substring).',
        },
        query: {
          type: 'string',
          description: 'Optional keyword filter matching path, summary, or operationId.',
        },
        limit: {
          type: 'number',
          description: 'Maximum endpoints to return (1-100, default: 30).',
        },
      },
    },
  },
];

interface ApiEndpointRow {
  method: string;
  path: string;
  tag: string;
  summary: string;
  operationId: string;
  docsUrl: string;
}

let cachedEndpoints: ApiEndpointRow[] | null = null;

function slugifyTag(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getApiEndpoints(): ApiEndpointRow[] {
  if (cachedEndpoints) return cachedEndpoints;
  const spec = JSON.parse(fs.readFileSync(OPENAPI_SCHEMA_PATH, 'utf8')) as {
    paths?: Record<
      string,
      Record<
        string,
        { tags?: string[]; summary?: string; operationId?: string }
      >
    >;
  };
  const rows: ApiEndpointRow[] = [];
  for (const [apiPath, methods] of Object.entries(spec.paths || {})) {
    for (const [method, op] of Object.entries(methods || {})) {
      if (!op || typeof op !== 'object') continue;
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(method.toLowerCase())) {
        continue;
      }
      const tag = op.tags?.[0] || 'Untagged';
      rows.push({
        method: method.toUpperCase(),
        path: apiPath,
        tag,
        summary: op.summary || '',
        operationId: op.operationId || '',
        docsUrl: `${SITE_URL}/reference/${slugifyTag(tag)}`,
      });
    }
  }
  cachedEndpoints = rows;
  return rows;
}

function toMarkdownUrl(locale: string, slugs: string[]): string {
  if (slugs.length === 0) return `${SITE_URL}/llms.mdx/${locale}`;
  return locale === 'en'
    ? `${SITE_URL}/en/${slugs.join('/')}.md`
    : `${SITE_URL}/${slugs.join('/')}.md`;
}

async function handleToolCall(
  name: string,
  args: Record<string, unknown> = {}
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  if (name === 'list_docs') {
    const locale = args.locale === 'en' ? 'en' : 'ja';
    const section = typeof args.section === 'string' ? args.section.trim() : '';
    const pages = source
      .getPages(locale)
      .filter((p) => !section || p.slugs[0] === section)
      .map((p) => ({
        slug: p.slugs.join('/') || 'index',
        title: p.data.title,
        description: p.data.description || '',
        url: `${SITE_URL}${p.url}`,
        markdownUrl: toMarkdownUrl(locale, p.slugs),
      }));
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ locale, count: pages.length, pages }, null, 2),
        },
      ],
    };
  }

  if (name === 'search_docs') {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    if (!query) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Missing required parameter: query' }],
      };
    }
    const locale = args.locale === 'en' ? 'en' : 'ja';
    const limit = Math.min(20, Math.max(1, Number(args.limit) || 8));
    const terms = query
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const pages = source.getPages(locale);
    const scored: Array<{
      score: number;
      slug: string;
      title: string;
      description: string;
      url: string;
      markdownUrl: string;
      snippet: string;
    }> = [];

    for (const p of pages) {
      const titleLower = (p.data.title || '').toLowerCase();
      const descLower = (p.data.description || '').toLowerCase();
      const slugLower = p.slugs.join('/').toLowerCase();
      let score = 0;

      for (const term of terms) {
        if (titleLower.includes(term)) score += 10;
        if (slugLower.includes(term)) score += 6;
        if (descLower.includes(term)) score += 4;
      }

      let snippet = p.data.description || '';
      if (score === 0 || scored.length < limit * 2) {
        const body = await p.data.getText('processed');
        const bodyLower = body.toLowerCase();
        let bodyHits = 0;
        let firstIdx = -1;
        for (const term of terms) {
          const idx = bodyLower.indexOf(term);
          if (idx !== -1) {
            bodyHits++;
            if (firstIdx === -1 || idx < firstIdx) firstIdx = idx;
          }
        }
        if (bodyHits > 0) {
          score += bodyHits * 2;
          const start = Math.max(0, firstIdx - 80);
          snippet = body.slice(start, start + 240).replace(/\s+/g, ' ').trim();
        }
      }

      if (score > 0) {
        scored.push({
          score,
          slug: p.slugs.join('/') || 'index',
          title: p.data.title,
          description: p.data.description || '',
          url: `${SITE_URL}${p.url}`,
          markdownUrl: toMarkdownUrl(locale, p.slugs),
          snippet,
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const results = scored.slice(0, limit).map(({ score: _score, ...rest }) => rest);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ query, locale, count: results.length, results }, null, 2),
        },
      ],
    };
  }

  if (name === 'get_doc') {
    const rawPath = typeof args.path === 'string' ? args.path.trim() : '';
    if (!rawPath) {
      return {
        isError: true,
        content: [{ type: 'text', text: 'Missing required parameter: path' }],
      };
    }
    let clean = rawPath
      .replace(/^https?:\/\/[^/]+/, '')
      .replace(/\.mdx?$/i, '')
      .replace(/^\/+|\/+$/g, '');

    let locale: 'ja' | 'en' = args.locale === 'en' ? 'en' : 'ja';
    if (clean === 'en' || clean.startsWith('en/')) {
      locale = 'en';
      clean = clean.replace(/^en\/?/, '');
    } else if (clean === 'ja' || clean.startsWith('ja/')) {
      locale = 'ja';
      clean = clean.replace(/^ja\/?/, '');
    }
    if (clean === 'index') clean = '';

    const slugs = clean ? clean.split('/') : [];
    const page = source.getPage(slugs, locale);
    if (!page) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Document not found for path="${rawPath}" (locale="${locale}"). Use list_docs or search_docs to discover valid paths.`,
          },
        ],
      };
    }
    const markdown = await getLLMText(page);
    return {
      content: [{ type: 'text', text: markdown }],
    };
  }

  if (name === 'list_api_endpoints') {
    const tagFilter =
      typeof args.tag === 'string' ? args.tag.trim().toLowerCase() : '';
    const queryFilter =
      typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
    const limit = Math.min(100, Math.max(1, Number(args.limit) || 30));

    const matched = getApiEndpoints()
      .filter((ep) => {
        if (tagFilter && !ep.tag.toLowerCase().includes(tagFilter)) return false;
        if (queryFilter) {
          const hay = `${ep.method} ${ep.path} ${ep.summary} ${ep.operationId} ${ep.tag}`.toLowerCase();
          if (!hay.includes(queryFilter)) return false;
        }
        return true;
      })
      .slice(0, limit);

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              specUrl: 'https://api.japan-ai.co.jp/api/swagger.json',
              count: matched.length,
              endpoints: matched,
            },
            null,
            2
          ),
        },
      ],
    };
  }

  return {
    isError: true,
    content: [{ type: 'text', text: `Unknown tool: ${name}` }],
  };
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET() {
  return Response.json(
    {
      name: SERVER_INFO.name,
      version: SERVER_INFO.version,
      protocol: 'Model Context Protocol (Streamable HTTP JSON-RPC 2.0)',
      endpoint: `${SITE_URL}/api/mcp`,
      tools: TOOLS.map((t) => ({ name: t.name, description: t.description })),
    },
    { headers: CORS_HEADERS }
  );
}

export async function POST(request: Request) {
  let body: {
    jsonrpc?: string;
    id?: string | number | null;
    method?: string;
    params?: Record<string, unknown>;
  };

  try {
    body = await request.json();
  } catch {
    return Response.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: invalid JSON' },
      },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const { id = null, method, params } = body;

  if (method === 'notifications/initialized') {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  if (method === 'ping') {
    return Response.json({ jsonrpc: '2.0', id, result: {} }, { headers: CORS_HEADERS });
  }

  if (method === 'initialize') {
    return Response.json(
      {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      },
      { headers: CORS_HEADERS }
    );
  }

  if (method === 'tools/list') {
    return Response.json(
      {
        jsonrpc: '2.0',
        id,
        result: { tools: TOOLS },
      },
      { headers: CORS_HEADERS }
    );
  }

  if (method === 'tools/call') {
    const toolName = typeof params?.name === 'string' ? params.name : '';
    const toolArgs =
      params?.arguments && typeof params.arguments === 'object'
        ? (params.arguments as Record<string, unknown>)
        : {};
    const result = await handleToolCall(toolName, toolArgs);
    return Response.json(
      { jsonrpc: '2.0', id, result },
      { headers: CORS_HEADERS }
    );
  }

  return Response.json(
    {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${String(method)}` },
    },
    { status: 200, headers: CORS_HEADERS }
  );
}
