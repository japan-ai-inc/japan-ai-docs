#!/usr/bin/env node
/**
 * Documentation integrity checks for CI and local validation:
 * 1. No leftover GitBook syntax ({% hint %}, data-view="cards")
 * 2. All internal links resolve to an existing MDX page
 * 3. JA and EN page trees stay in parity
 * 4. Drift checks against live reference specs (advisory):
 *    - Public API paths (/api/v1/...) vs scripts/openapi/swagger.json
 *    - CLI commands (jai-studio <group> <cmd>) vs scripts/generated/cli-manifest.json
 *    - SDK methods (client.<module>.<method>()) vs scripts/generated/sdk-manifest.json
 */
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const CONTENT_DIR = path.join(REPO_ROOT, 'content');
const SWAGGER_PATH = path.join(REPO_ROOT, 'scripts/openapi/swagger.json');
const SDK_MANIFEST_PATH = path.join(REPO_ROOT, 'scripts/generated/sdk-manifest.json');
const CLI_MANIFEST_PATH = path.join(REPO_ROOT, 'scripts/generated/cli-manifest.json');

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

const allValidRoutes = new Set([
  ...localeRoutes.ja,
  ...localeRoutes.en,
  '/llms.txt',
  '/llms-full.txt',
  '/api/mcp',
]);

// Check JA/EN parity
const jaSlugs = new Set(allFiles.filter((f) => f.locale === 'ja').map((f) => f.rel));
const enSlugs = new Set(allFiles.filter((f) => f.locale === 'en').map((f) => f.rel));
for (const s of jaSlugs) {
  if (!enSlugs.has(s)) warnings.push(`Missing EN counterpart for content/ja/${s}`);
}
for (const s of enSlugs) {
  if (!jaSlugs.has(s)) warnings.push(`Missing JA counterpart for content/en/${s}`);
}

// Build OpenAPI path matchers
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

// Build SDK method lookup (module -> Set<method>)
const sdkMethods = new Map();
if (fs.existsSync(SDK_MANIFEST_PATH)) {
  const sdk = JSON.parse(fs.readFileSync(SDK_MANIFEST_PATH, 'utf8'));
  for (const mod of sdk.modules || []) {
    sdkMethods.set(
      mod.property,
      new Set((mod.methods || []).map((m) => m.name))
    );
  }
}

// Build CLI command tree lookup (Set of valid command prefixes like "agents list")
const cliCommands = new Set();
const cliGroups = new Set();
if (fs.existsSync(CLI_MANIFEST_PATH)) {
  const cli = JSON.parse(fs.readFileSync(CLI_MANIFEST_PATH, 'utf8'));
  function collectCli(cmd) {
    const parts = cmd.fullCommand.split(' ').slice(1); // drop "jai-studio"
    if (parts.length === 1) cliGroups.add(parts[0]);
    if (parts.length > 0) cliCommands.add(parts.join(' '));
    for (const alias of cmd.aliases || []) {
      const aliased = [...parts.slice(0, -1), alias].join(' ');
      if (aliased) cliCommands.add(aliased);
    }
    for (const sub of cmd.subcommands || []) collectCli(sub);
  }
  for (const g of cli.groups || []) collectCli(g);
}

const unknownEndpoints = new Set();
const unknownSdkCalls = new Set();
const unknownCliCmds = new Set();

for (const { file, rel, locale } of allFiles) {
  const isGenerated =
    rel.startsWith('developers/reference/') && rel !== 'developers/reference/index.mdx';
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

  // 4. Drift checks against live specs (run once on primary locale)
  if (locale === 'ja') {
    if (swaggerMatchers.length > 0) {
      for (const m of raw.matchAll(/\/api\/v1\/[a-zA-Z0-9_./{}:-]+/g)) {
        const ep = m[0].replace(/[.,;:)'"`]+$/, '');
        if (ep.includes('...') || ep.endsWith('/')) continue;
        const normalized = ep
          .replace(/<[^>]+>/g, '{param}')
          .replace(/:[a-zA-Z0-9_]+/g, '{param}');
        const matched = swaggerMatchers.some((re) => re.test(normalized));
        if (!matched) {
          unknownEndpoints.add(`${ep} (in ${relFromRoot})`);
        }
      }
    }

    if (sdkMethods.size > 0) {
      for (const m of raw.matchAll(/\bclient\.([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)\s*\(/g)) {
        const [, modName, methodName] = m;
        const allowed = sdkMethods.get(modName);
        if (!allowed) {
          unknownSdkCalls.add(`client.${modName}.${methodName}() [unknown module] (in ${relFromRoot})`);
        } else if (!allowed.has(methodName)) {
          unknownSdkCalls.add(`client.${modName}.${methodName}() (in ${relFromRoot})`);
        }
      }
    }

    if (cliCommands.size > 0) {
      for (const m of raw.matchAll(/\bjai-studio\s+([a-z][a-z0-9-]*)(?:\s+([a-z][a-z0-9-]*))?/g)) {
        const [, group, sub] = m;
        if (group === 'help' || group.startsWith('-')) continue;
        if (!cliGroups.has(group)) {
          unknownCliCmds.add(`jai-studio ${group} [unknown group] (in ${relFromRoot})`);
        } else if (sub && !sub.startsWith('-') && !cliCommands.has(`${group} ${sub}`)) {
          unknownCliCmds.add(`jai-studio ${group} ${sub} (in ${relFromRoot})`);
        }
      }
    }
  }
}

console.log(`Checked ${allFiles.length} MDX files (${jaSlugs.size} ja, ${enSlugs.size} en).`);

function printAdvisory(label, set) {
  if (set.size === 0) return;
  console.log(`\n[advisory] ${set.size} ${label}:`);
  for (const item of [...set].slice(0, 15)) console.log(`  - ${item}`);
  if (set.size > 15) console.log(`  ... and ${set.size - 15} more`);
}

printAdvisory('/api/v1/* path(s) not matched in swagger.json', unknownEndpoints);
printAdvisory('SDK call(s) not matched in @japan-ai-inc/studio-sdk', unknownSdkCalls);
printAdvisory('CLI command(s) not matched in jai-studio tree', unknownCliCmds);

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
