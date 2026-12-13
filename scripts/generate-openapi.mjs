import fs from 'node:fs';
import path from 'node:path';
import { generateFiles } from 'fumadocs-openapi';
import { createOpenAPI } from 'fumadocs-openapi/server';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SWAGGER_URL =
  process.env.SWAGGER_URL || 'https://api.japan-ai.co.jp/api/swagger.json';
const SWAGGER_PATH = path.join(REPO_ROOT, 'scripts/openapi/swagger.json');

async function fetchSwaggerIfRequested() {
  const shouldFetch =
    process.argv.includes('--fetch') || !fs.existsSync(SWAGGER_PATH);
  if (!shouldFetch) {
    console.log(`[openapi] Using cached schema: ${path.relative(REPO_ROOT, SWAGGER_PATH)}`);
    return;
  }

  console.log(`[openapi] Fetching ${SWAGGER_URL}...`);
  try {
    const res = await fetch(SWAGGER_URL, {
      headers: { 'User-Agent': 'japan-ai-docs-builder' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const json = await res.json();
    fs.mkdirSync(path.dirname(SWAGGER_PATH), { recursive: true });
    fs.writeFileSync(SWAGGER_PATH, `${JSON.stringify(json, null, 2)}\n`, 'utf8');
    console.log(`[openapi] Updated ${path.relative(REPO_ROOT, SWAGGER_PATH)}`);
  } catch (err) {
    if (fs.existsSync(SWAGGER_PATH)) {
      console.warn(
        `[openapi] Failed to fetch live schema (${err.message}); falling back to cached snapshot.`
      );
    } else {
      throw err;
    }
  }
}

function cleanDir(dir) {
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.mkdirSync(dir, { recursive: true });
}

await fetchSwaggerIfRequested();

const openapi = createOpenAPI({
  input: {
    'public-api': SWAGGER_PATH,
  },
});

const locales = [
  {
    code: 'ja',
    title: 'Public API リファレンス',
    description:
      '本番環境（https://api.japan-ai.co.jp/api/swagger.json）から自動生成された JAPAN AI Public API の OpenAPI リファレンスです。',
  },
  {
    code: 'en',
    title: 'Public API Reference',
    description:
      'Auto-generated OpenAPI reference for the JAPAN AI Public API from production (https://api.japan-ai.co.jp/api/swagger.json).',
  },
];

for (const locale of locales) {
  const outDir = path.join(REPO_ROOT, 'content', locale.code, 'reference');
  cleanDir(outDir);

  await generateFiles({
    input: openapi,
    output: outDir,
    per: 'tag',
    meta: true,
    includeDescription: true,
    addGeneratedComment: true,
    slugify: (name) =>
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, ''),
  });

  // Add an overview index page for the reference section
  const generatedFiles = fs
    .readdirSync(outDir)
    .filter((f) => f.endsWith('.mdx'))
    .sort();

  const indexContent = `---
title: ${JSON.stringify(locale.title)}
description: ${JSON.stringify(locale.description)}
---

${locale.description}

- **Base URL**: \`https://api.japan-ai.co.jp\`
- **OpenAPI Spec**: [\`/api/swagger.json\`](https://api.japan-ai.co.jp/api/swagger.json)
- **Authentication**: \`x-api-key: <PROJECT_API_KEY>\` ${locale.code === 'ja' ? 'または' : 'or'} \`Authorization: Bearer <PROJECT_API_KEY>\`

${locale.code === 'ja' ? '左のサイドバーから各 API グループのエンドポイント仕様・リクエスト/レスポンススキーマを確認できます。' : 'Select an API group from the sidebar to inspect endpoint specifications, parameters, and request/response schemas.'}
`;
  fs.writeFileSync(path.join(outDir, 'index.mdx'), indexContent, 'utf8');

  const meta = {
    title: locale.title,
    defaultOpen: false,
    pages: ['index', ...generatedFiles.map((f) => f.replace(/\.mdx$/, ''))],
  };
  fs.writeFileSync(
    path.join(outDir, 'meta.json'),
    `${JSON.stringify(meta, null, 2)}\n`,
    'utf8'
  );

  console.log(
    `[openapi:${locale.code}] Generated ${generatedFiles.length} tag pages + index -> ${path.relative(REPO_ROOT, outDir)}`
  );
}
