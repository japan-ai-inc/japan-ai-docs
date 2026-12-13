#!/usr/bin/env node
/**
 * Documentation integrity checks for CI and local validation:
 * 1. No leftover GitBook syntax ({% hint %}, data-view="cards")
 * 2. All internal links resolve to an existing MDX page
 * 3. JA and EN page trees stay in parity
 * 4. Public API paths (/api/v1/...) mentioned in hand-written docs exist in swagger.json (advisory)
 */
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const CONTENT_DIR = path.join(REPO_ROOT, 'content');
const SWAGGER_PATH = path.join(REPO_ROOT, 'scripts/openapi/swagger.json');

function walkMdx(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMdx(full, out);
    else if (entry.name.endsWith('.mdx')) out.push(full);
  }
  return out;
}

const errors = [];
const warnings = [];

const localeRoutes = { ja: new Set(), en: new Set() };
const allFiles = [];

for (const locale of ['ja', 'en']) {
  const base = path.join(CONTENT_DIR, locale);
  const files = walkMdx(base);
  for (const file of files) {
    const rel = path.relative(base, file).split(path.sep).join('/');
    const noExt = rel.replace(/\.mdx$/, '');
    const slug = noExt === 'index' ? '' : noExt.replace(/\/index$/, '');
    const route = locale === 'en' ? (slug ? `/en/${slug}` : '/en') : slug ? `/${slug}` : '/';
    localeRoutes[locale].add(route);
    allFiles.push({ locale, file, rel, route });
  }
}

const allValidRoutes = new Set([...localeRoutes.ja, ...localeRoutes.en, '/llms.txt', '/llms-full.txt']);

// Check JA/EN parity
const jaSlugs = new Set(allFiles.filter((f) => f.locale === 'ja').map((f) => f.rel));
const enSlugs = new Set(allFiles.filter((f) => f.locale === 'en').map((f) => f.rel));
for (const s of jaSlugs) {
  if (!enSlugs.has(s)) warnings.push(`Missing EN counterpart for content/ja/${s}`);
}
for (const s of enSlugs) {
  if (!jaSlugs.has(s)) warnings.push(`Missing JA counterpart for content/en/${s}`);
}

// Build OpenAPI path matchers for endpoint check
const swaggerMatchers = [];
if (fs.existsSync(SWAGGER_PATH)) {
  const spec = JSON.parse(fs.readFileSync(SWAGGER_PATH, 'utf8'));
  for (const apiPath of Object.keys(spec.paths || {})) {
    const regexStr =
      '^' +
      apiPath
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\\\{[^}]+\\\}/g, '[^/]+') +
      '$';
    swaggerMatchers.push(new RegExp(regexStr));
  }
}

const unknownEndpoints = new Set();

for (const { file, rel, locale } of allFiles) {
  const isGenerated = rel.startsWith('reference/') && rel !== 'reference/index.mdx';
  if (isGenerated) continue;

  const raw = fs.readFileSync(file, 'utf8');
  const relFromRoot = path.relative(REPO_ROOT, file);

  // 1. Check frontmatter title
  if (!raw.startsWith('---\n') || !/^title:\s+/m.test(raw.slice(0, 500))) {
    errors.push(`${relFromRoot}: missing frontmatter title`);
  }

  // Strip fenced code blocks before checking syntax/links
  const outsideCode = raw.replace(/```[\s\S]*?```/g, '');

  // 2. Check leftover GitBook syntax
  if (/\{%\s*(?:hint|endhint|tabs|endtabs|tab|endtab)/.test(outsideCode)) {
    errors.push(`${relFromRoot}: contains leftover GitBook {% ... %} syntax`);
  }
  if (/data-view="cards"/.test(outsideCode)) {
    errors.push(`${relFromRoot}: contains leftover GitBook data-view="cards" table`);
  }

  // 3. Check markdown links and <Card href="...">
  const linkTargets = [];
  for (const m of outsideCode.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)) {
    linkTargets.push(m[1]);
  }
  for (const m of outsideCode.matchAll(/href="([^"]+)"/g)) {
    linkTargets.push(m[1]);
  }

  for (const target of linkTargets) {
    if (/^(https?:|mailto:|tel:|#)/i.test(target)) continue;
    const clean = target.split('#')[0].split('?')[0].replace(/\/+$/, '') || '/';
    if (clean.endsWith('.md') || clean.endsWith('.mdx')) {
      errors.push(`${relFromRoot}: unresolved markdown link "${target}"`);
      continue;
    }
    if (!allValidRoutes.has(clean)) {
      errors.push(`${relFromRoot}: broken internal link "${target}" (resolved "${clean}")`);
    }
  }

  // 4. Advisory check for /api/v1/... endpoints against swagger.json
  if (swaggerMatchers.length > 0 && locale === 'ja') {
    for (const m of raw.matchAll(/\/api\/v1\/[a-zA-Z0-9_./{}:-]+/g)) {
      const ep = m[0].replace(/[.,;:)'"`]+$/, '');
      if (ep.includes('...') || ep.endsWith('/')) continue;
      const normalized = ep.replace(/<[^>]+>/g, '{param}').replace(/:[a-zA-Z0-9_]+/g, '{param}');
      const matched = swaggerMatchers.some((re) => re.test(normalized));
      if (!matched) {
        unknownEndpoints.add(`${ep} (in ${relFromRoot})`);
      }
    }
  }
}

console.log(`Checked ${allFiles.length} MDX files (${jaSlugs.size} ja, ${enSlugs.size} en).`);

if (unknownEndpoints.size > 0) {
  console.log(`\n[advisory] ${unknownEndpoints.size} /api/v1/* path(s) in hand-written docs not matched in swagger.json:`);
  for (const item of [...unknownEndpoints].slice(0, 20)) {
    console.log(`  - ${item}`);
  }
  if (unknownEndpoints.size > 20) {
    console.log(`  ... and ${unknownEndpoints.size - 20} more`);
  }
}

if (warnings.length > 0) {
  console.warn(`\n[warnings] ${warnings.length}:`);
  for (const w of warnings.slice(0, 20)) console.warn(`  - ${w}`);
}

if (errors.length > 0) {
  console.error(`\n[errors] ${errors.length}:`);
  for (const e of errors.slice(0, 50)) console.error(`  - ${e}`);
  process.exit(1);
}

console.log('All required documentation checks passed.');
