#!/usr/bin/env node
/**
 * Fetches (or reads cached) production OpenAPI spec from JAPAN AI Public API
 * and generates Fumadocs MDX pages under content/{ja,en}/developers/reference/,
 * automatically grouped by JAI product domain.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createOpenAPI } from 'fumadocs-openapi/server';
import { generateFiles } from 'fumadocs-openapi';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SWAGGER_URL =
  process.env.JAI_SWAGGER_URL || 'https://api.japan-ai.co.jp/api/swagger.json';
const SWAGGER_PATH = path.join(REPO_ROOT, 'scripts/openapi/swagger.json');
const SHOULD_FETCH = process.argv.includes('--fetch') || !fs.existsSync(SWAGGER_PATH);

if (SHOULD_FETCH) {
  console.log(`[openapi] Fetching ${SWAGGER_URL} ...`);
  const res = await fetch(SWAGGER_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${SWAGGER_URL}: ${res.status} ${res.statusText}`);
  }
  const text = await res.text();
  JSON.parse(text);
  fs.mkdirSync(path.dirname(SWAGGER_PATH), { recursive: true });
  fs.writeFileSync(SWAGGER_PATH, text, 'utf8');
  console.log(`[openapi] Saved ${text.length} bytes to ${path.relative(REPO_ROOT, SWAGGER_PATH)}`);
} else {
  console.log(`[openapi] Using cached spec at ${path.relative(REPO_ROOT, SWAGGER_PATH)}`);
}

const openapi = createOpenAPI({
  input: {
    'public-api': SWAGGER_PATH,
  },
});

function cleanOpenApiFiles(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const preserve = new Set(['sdk.mdx', 'cli.mdx']);
  for (const entry of fs.readdirSync(dir)) {
    if (preserve.has(entry)) continue;
    fs.rmSync(path.join(dir, entry), { recursive: true, force: true });
  }
}

function classifyApiSlug(slug) {
  if (slug.startsWith('japan-ai-speech-')) return 'speech';
  if (['agents', 'japan-ai-chat', 'conversation-flows'].includes(slug)) return 'agent';
  if (['workflows', 'scheduled-tasks'].includes(slug)) return 'automation';
  if (
    [
      'custom-objects',
      'custom-objects-api',
      'ontology',
      'ontology-v2',
      'pages',
      'pages-api',
      'project-members',
      'storage',
    ].includes(slug)
  ) {
    return 'studio';
  }
  if (
    [
      'model-catalog',
      'credit-usage',
      'dataset',
      'dataset-api',
      'datasets',
      'import',
      'search',
      'identify-by-image',
      'identify-by-image-api',
    ].includes(slug)
  ) {
    return 'platform';
  }
  if (slug.includes('sales-engagement')) return 'solutions';
  return 'other';
}

export function buildReferenceMetaPages(slugs, locale) {
  const isJa = locale === 'ja';
  const buckets = {
    platform: [],
    agent: [],
    automation: [],
    studio: [],
    speech: [],
    solutions: [],
    other: [],
  };

  for (const slug of slugs) {
    buckets[classifyApiSlug(slug)].push(slug);
  }

  const pages = ['index'];
  const hasSdk = fs.existsSync(
    path.join(REPO_ROOT, 'content', locale, 'developers/reference/sdk.mdx')
  );
  const hasCli = fs.existsSync(
    path.join(REPO_ROOT, 'content', locale, 'developers/reference/cli.mdx')
  );
  if (hasSdk || hasCli) {
    pages.push('---SDK & CLI---');
    if (hasSdk) pages.push('sdk');
    if (hasCli) pages.push('cli');
  }

  const groups = [
    ['platform', isJa ? '---API: Platform & Core---' : '---API: Platform & Core---'],
    ['agent', '---API: Agent---'],
    ['automation', '---API: Workflow & Tasks---'],
    ['studio', '---API: Studio---'],
    ['speech', '---API: Speech---'],
    ['solutions', '---API: Solutions---'],
    ['other', '---API: Other---'],
  ];

  for (const [key, label] of groups) {
    if (buckets[key].length > 0) {
      pages.push(label, ...buckets[key].sort());
    }
  }

  return pages;
}

const locales = [
  {
    code: 'ja',
    title: 'API / SDK / CLI リファレンス',
    description:
      'JAPAN AI Public API（OpenAPI）・TypeScript SDK・CLI（jai-studio）の自動生成リファレンスです。',
  },
  {
    code: 'en',
    title: 'API / SDK / CLI Reference',
    description:
      'Auto-generated reference for the JAPAN AI Public API (OpenAPI), TypeScript SDK, and jai-studio CLI.',
  },
];

for (const locale of locales) {
  const outDir = path.join(REPO_ROOT, 'content', locale.code, 'developers/reference');
  cleanOpenApiFiles(outDir);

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

  const generatedSlugs = fs
    .readdirSync(outDir)
    .filter((f) => f.endsWith('.mdx') && !['index.mdx', 'sdk.mdx', 'cli.mdx'].includes(f))
    .map((f) => f.replace(/\.mdx$/, ''))
    .sort();

  const prefix = locale.code === 'en' ? '/en' : '';
  const indexContent = `---
title: ${JSON.stringify(locale.title)}
description: ${JSON.stringify(locale.description)}
---

${locale.description}

- **Base URL**: \`https://api.japan-ai.co.jp\`
- **OpenAPI Spec**: [\`/api/swagger.json\`](https://api.japan-ai.co.jp/api/swagger.json)
- **Authentication**: \`x-api-key: <PROJECT_API_KEY>\` ${locale.code === 'ja' ? 'または' : 'or'} \`Authorization: Bearer <PROJECT_API_KEY>\`
- **SDK Reference**: [${locale.code === 'ja' ? 'TypeScript SDK リファレンス' : 'TypeScript SDK Reference'}](${prefix}/developers/reference/sdk)
- **CLI Reference**: [${locale.code === 'ja' ? 'CLI コマンドリファレンス' : 'CLI Command Reference'}](${prefix}/developers/reference/cli)

${locale.code === 'ja' ? '左のサイドバーでは、Platform / Agent / Workflow & Tasks / Studio / Speech / Solutions の領域別に全エンドポイント仕様を参照できます。' : 'Use the sidebar to browse endpoints grouped by Platform, Agent, Workflow & Tasks, Studio, Speech, and Solutions.'}
`;
  fs.writeFileSync(path.join(outDir, 'index.mdx'), indexContent, 'utf8');

  const meta = {
    title: locale.code === 'ja' ? 'リファレンス (API / SDK / CLI)' : 'Reference (API / SDK / CLI)',
    defaultOpen: true,
    pages: buildReferenceMetaPages(generatedSlugs, locale.code),
  };
  fs.writeFileSync(
    path.join(outDir, 'meta.json'),
    `${JSON.stringify(meta, null, 2)}\n`,
    'utf8'
  );

  console.log(
    `[openapi:${locale.code}] Generated ${generatedSlugs.length} tag pages + index -> ${path.relative(REPO_ROOT, outDir)}`
  );
}
