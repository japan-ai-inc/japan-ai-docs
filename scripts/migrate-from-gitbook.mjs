#!/usr/bin/env node
/**
 * Migrates GitBook Markdown content from repo root (ja) and en/ (en)
 * into content/ja/ and content/en/ as standard MDX + Fumadocs meta.json.
 *
 * Preserves directory layout, converts GitBook {% hint %} blocks to <Callout>,
 * converts homepage <table data-view="cards"> to <Cards>, rewrites relative
 * .md links to clean Fumadocs routes, and generates meta.json from SUMMARY.md.
 */
import fs from 'node:fs';
import path from 'node:path';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const CONTENT_DIRS = [
  'getting-started',
  'use',
  'build',
  'labs',
  'operations',
  'distribution',
  'development',
  'cli',
  'api',
  'page-runtime',
  'object-sql',
  'troubleshooting',
  'sections',
];

const HINT_TYPE_MAP = {
  warning: 'warn',
  info: 'info',
  danger: 'error',
  success: 'info',
};

function yamlString(str) {
  return JSON.stringify(str);
}

function stripMarkdownInline(text) {
  return text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractDescription(bodyWithoutH1) {
  const lines = bodyWithoutH1.split('\n');
  const paragraph = [];
  let inCode = false;
  let inHint = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    if (line.startsWith('{% hint')) {
      inHint = true;
      continue;
    }
    if (line.startsWith('{% endhint')) {
      inHint = false;
      continue;
    }
    if (inHint) continue;
    if (!line) {
      if (paragraph.length > 0) break;
      continue;
    }
    if (
      line.startsWith('#') ||
      line.startsWith('>') ||
      line.startsWith('|') ||
      line.startsWith('<') ||
      line.startsWith('- ') ||
      line.startsWith('* ')
    ) {
      if (paragraph.length > 0) break;
      continue;
    }
    paragraph.push(line);
  }
  const clean = stripMarkdownInline(paragraph.join(' '));
  return clean.length > 180 ? `${clean.slice(0, 177)}...` : clean;
}

function resolveRoute(relSourcePath, href, locale) {
  const [rawTarget, hash] = href.split('#');
  if (!rawTarget || /^(https?:|mailto:|tel:)/i.test(rawTarget)) {
    return href;
  }
  if (!rawTarget.endsWith('.md')) {
    return href;
  }
  const sourceDir = path.posix.dirname(relSourcePath);
  let resolved = path.posix.normalize(path.posix.join(sourceDir, rawTarget));
  resolved = resolved.replace(/\.md$/, '');
  if (resolved === 'README' || resolved === './README' || resolved === '.') {
    resolved = '';
  }
  const prefix = locale === 'en' ? '/en' : '';
  const route = resolved ? `${prefix}/${resolved}` : prefix || '/';
  return hash ? `${route}#${hash}` : route;
}

function convertCardsTable(content, relSourcePath, locale) {
  return content.replace(
    /<table\s+data-view="cards">[\s\S]*?<\/table>/g,
    (tableHtml) => {
      const rows = [...tableHtml.matchAll(/<tr>([\s\S]*?)<\/tr>/g)];
      const cards = [];
      for (const [, rowHtml] of rows) {
        const tds = [...rowHtml.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(
          (m) => m[1]
        );
        if (tds.length < 3) continue;
        const title = stripMarkdownInline(tds[0]);
        const description = stripMarkdownInline(tds[1]);
        const hrefMatch = tds[2].match(/href="([^"]+)"/);
        if (!hrefMatch) continue;
        const href = resolveRoute(relSourcePath, hrefMatch[1], locale);
        cards.push(
          `  <Card title=${JSON.stringify(title)} description=${JSON.stringify(description)} href=${JSON.stringify(href)} />`
        );
      }
      if (cards.length === 0) return tableHtml;
      return `<Cards>\n${cards.join('\n')}\n</Cards>`;
    }
  );
}

function convertMarkdownToMdx(raw, relSourcePath, locale) {
  let text = raw.replace(/\r\n/g, '\n');

  // Extract first H1 as title
  let title = '';
  const h1Match = text.match(/^#\s+(.+)\n+/);
  if (h1Match) {
    title = stripMarkdownInline(h1Match[1]);
    text = text.slice(h1Match[0].length);
  } else {
    title = path.basename(relSourcePath, '.md');
  }

  const description = extractDescription(text);

  // Convert GitBook cards table
  text = convertCardsTable(text, relSourcePath, locale);

  // Convert {% hint style="..." %} ... {% endhint %} to <Callout>
  text = text.replace(
    /\{%\s*hint\s+style="([^"]+)"\s*%\}\n?([\s\S]*?)\n?\{%\s*endhint\s*%\}/g,
    (_, style, inner) => {
      const type = HINT_TYPE_MAP[style] ?? 'info';
      return `<Callout type="${type}">\n${inner.trim()}\n</Callout>`;
    }
  );

  // Process outside fenced code blocks: rewrite relative .md links and escape bare <Project name>
  const segments = text.split(/(```[\s\S]*?```)/g);
  const transformed = segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg; // fenced code block untouched
      // Rewrite markdown links [label](path.md#anchor)
      let out = seg.replace(
        /(\[[^\]]+\])\(([^)\s]+)\)/g,
        (match, label, target) => {
          if (/\.md(?:#.*)?$/.test(target) && !/^https?:/i.test(target)) {
            return `${label}(${resolveRoute(relSourcePath, target, locale)})`;
          }
          return match;
        }
      );
      // Escape bare angle-bracket placeholders like <Project name> outside inline code
      out = out
        .split(/(`[^`\n]+`)/g)
        .map((part, pIdx) => {
          if (pIdx % 2 === 1) return part;
          return part
            .replace(/<Project name>/g, '`<Project name>`')
            .replace(/<([、,])/g, '`<$1`');
        })
        .join('');
      return out;
    })
    .join('');

  const fmLines = ['---', `title: ${yamlString(title)}`];
  if (description) {
    fmLines.push(`description: ${yamlString(description)}`);
  }
  fmLines.push('---', '');

  return `${fmLines.join('\n')}\n${transformed.trim()}\n`;
}

function parseSummaryToMetaPages(summaryPath, locale) {
  const raw = fs.readFileSync(summaryPath, 'utf8');
  const lines = raw.split('\n');
  const pages = [];

  for (const line of lines) {
    const topMatch = line.match(/^\*\s+\[([^\]]+)\]\(([^)]+)\)/);
    const subMatch = line.match(/^\s+\*\s+\[([^\]]+)\]\(([^)]+)\)/);

    if (topMatch) {
      const [, label, target] = topMatch;
      const slug = target.replace(/\.md$/, '');
      if (slug === 'README') {
        pages.push('index');
      } else {
        pages.push(`---${label}---`);
        pages.push(slug);
      }
    } else if (subMatch) {
      const [, , target] = subMatch;
      const slug = target.replace(/\.md$/, '');
      pages.push(slug);
    }
  }

  // Add auto-generated OpenAPI reference section at the end
  pages.push(locale === 'ja' ? '---API リファレンス (OpenAPI)---' : '---API Reference (OpenAPI)---');
  pages.push('reference');

  return pages;
}

function migrateLocale(locale, sourceBaseDir, targetBaseDir) {
  fs.mkdirSync(targetBaseDir, { recursive: true });
  let count = 0;

  // Migrate README.md -> index.mdx
  const readmeSrc = path.join(sourceBaseDir, 'README.md');
  if (fs.existsSync(readmeSrc)) {
    const mdx = convertMarkdownToMdx(
      fs.readFileSync(readmeSrc, 'utf8'),
      'README.md',
      locale
    );
    fs.writeFileSync(path.join(targetBaseDir, 'index.mdx'), mdx, 'utf8');
    count++;
  }

  // Migrate all content directories preserving structure
  for (const dir of CONTENT_DIRS) {
    const srcDir = path.join(sourceBaseDir, dir);
    if (!fs.existsSync(srcDir)) continue;
    const dstDir = path.join(targetBaseDir, dir);
    fs.mkdirSync(dstDir, { recursive: true });

    for (const file of fs.readdirSync(srcDir).sort()) {
      if (!file.endsWith('.md')) continue;
      const relSourcePath = path.posix.join(dir, file);
      const mdx = convertMarkdownToMdx(
        fs.readFileSync(path.join(srcDir, file), 'utf8'),
        relSourcePath,
        locale
      );
      const outName = file.replace(/\.md$/, '.mdx');
      fs.writeFileSync(path.join(dstDir, outName), mdx, 'utf8');
      count++;
    }
  }

  // Generate root meta.json from SUMMARY.md
  const summaryPath = path.join(sourceBaseDir, 'SUMMARY.md');
  if (fs.existsSync(summaryPath)) {
    const pages = parseSummaryToMetaPages(summaryPath, locale);
    const meta = {
      title: locale === 'ja' ? 'JAPAN AI Docs' : 'JAPAN AI Docs',
      pages,
    };
    fs.writeFileSync(
      path.join(targetBaseDir, 'meta.json'),
      `${JSON.stringify(meta, null, 2)}\n`,
      'utf8'
    );
  }

  console.log(`[${locale}] Migrated ${count} MDX files -> ${path.relative(REPO_ROOT, targetBaseDir)}`);
}

migrateLocale('ja', REPO_ROOT, path.join(REPO_ROOT, 'content/ja'));
migrateLocale('en', path.join(REPO_ROOT, 'en'), path.join(REPO_ROOT, 'content/en'));
