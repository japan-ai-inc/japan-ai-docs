#!/usr/bin/env node
/**
 * Auto-generates SDK and CLI reference MDX pages and machine-readable manifests
 * from the installed @japan-ai-inc/studio-sdk package:
 *   - TypeScript .d.ts AST -> content/{ja,en}/reference/sdk.mdx + scripts/generated/sdk-manifest.json
 *   - Commander CLI tree   -> content/{ja,en}/reference/cli.mdx + scripts/generated/cli-manifest.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const GENERATED_DIR = path.join(REPO_ROOT, 'scripts/generated');
const require = createRequire(import.meta.url);

const sdkPkgPath = require.resolve('@japan-ai-inc/studio-sdk/package.json');
const sdkRoot = path.dirname(sdkPkgPath);
const sdkPkg = JSON.parse(fs.readFileSync(sdkPkgPath, 'utf8'));

function escapeMdxCell(str) {
  return String(str || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\|/g, '\\|')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\s+/g, ' ')
    .trim();
}

function getJsDocSummary(node, sourceFile) {
  const fullText = sourceFile.getFullText();
  const ranges = ts.getLeadingCommentRanges(fullText, node.getFullStart()) || [];
  for (let i = ranges.length - 1; i >= 0; i--) {
    const raw = fullText.slice(ranges[i].pos, ranges[i].end);
    if (!raw.startsWith('/**')) continue;
    const cleaned = raw
      .replace(/^\/\*\*/, '')
      .replace(/\*\/$/, '')
      .split('\n')
      .map((line) => line.replace(/^\s*\*\s?/, '').trim())
      .filter((line) => line && !line.startsWith('@'))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned) return cleaned;
  }
  return '';
}

function parseSdkFromDts() {
  const clientDtsPath = path.join(sdkRoot, 'src/client.d.ts');
  const clientSrc = ts.createSourceFile(
    clientDtsPath,
    fs.readFileSync(clientDtsPath, 'utf8'),
    ts.ScriptTarget.Latest,
    true
  );

  // Map imported class name -> module relative path
  const importMap = new Map();
  const moduleGetters = [];

  for (const stmt of clientSrc.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const spec = stmt.moduleSpecifier.text;
      const named = stmt.importClause?.namedBindings;
      if (named && ts.isNamedImports(named)) {
        for (const el of named.elements) {
          importMap.set(el.name.text, spec);
        }
      }
    }
    if (ts.isClassDeclaration(stmt) && stmt.name?.text === 'StudioClient') {
      for (const member of stmt.members) {
        if (ts.isGetAccessorDeclaration(member) && ts.isIdentifier(member.name)) {
          const propName = member.name.text;
          const returnType = member.type ? member.type.getText(clientSrc) : '';
          moduleGetters.push({ propName, className: returnType });
        }
      }
    }
  }

  const modules = [];
  for (const { propName, className } of moduleGetters) {
    const importPath = importMap.get(className);
    if (!importPath) continue;
    const modDir = path.resolve(path.dirname(clientDtsPath), importPath);
    const dtsFiles = fs
      .readdirSync(modDir)
      .filter((f) => f.endsWith('-client.d.ts'))
      .sort();
    if (dtsFiles.length === 0) continue;

    const dtsPath = path.join(modDir, dtsFiles[0]);
    const sf = ts.createSourceFile(
      dtsPath,
      fs.readFileSync(dtsPath, 'utf8'),
      ts.ScriptTarget.Latest,
      true
    );

    const methods = [];
    for (const stmt of sf.statements) {
      if (!ts.isClassDeclaration(stmt) || stmt.name?.text !== className) continue;
      for (const member of stmt.members) {
        const isPrivate = member.modifiers?.some(
          (m) =>
            m.kind === ts.SyntaxKind.PrivateKeyword ||
            m.kind === ts.SyntaxKind.ProtectedKeyword
        );
        if (isPrivate) continue;
        if (ts.isMethodDeclaration(member) && ts.isIdentifier(member.name)) {
          const name = member.name.text;
          const params = member.parameters.map((p) => p.getText(sf)).join(', ');
          const returnType = member.type ? member.type.getText(sf) : 'unknown';
          const doc = getJsDocSummary(member, sf);
          methods.push({
            name,
            signature: `${name}(${params}): ${returnType}`,
            params,
            returnType,
            doc,
          });
        }
      }
    }
    modules.push({ property: propName, className, methods });
  }

  return {
    packageName: sdkPkg.name,
    version: sdkPkg.version,
    modules,
  };
}

function parseCliTree() {
  const sdkRequire = createRequire(sdkPkgPath);
  const { Command } = sdkRequire('commander');
  const cmdDir = path.join(sdkRoot, 'src/cli/commands');
  const program = new Command();
  program
    .name('jai-studio')
    .description('CLI for Japan AI Studio platform')
    .version(sdkPkg.version, '--version', 'Print CLI version')
    .option('--profile <name>', 'Use a specific profile')
    .option('--env <env>', 'Environment: staging, production, or a custom URL')
    .option('--key <key>', 'Override API key (project API key, pak_...)')
    .option('--pretty', 'Pretty-print JSON output')
    .option('--debug', 'Show full server error responses');

  const dummyClient = () => {
    throw new Error('Not available during docs generation');
  };

  for (const file of fs.readdirSync(cmdDir).sort()) {
    if (!file.endsWith('.js')) continue;
    const mod = require(path.join(cmdDir, file));
    for (const fn of Object.values(mod)) {
      if (typeof fn === 'function' && fn.name.startsWith('register')) {
        fn(program, dummyClient);
      }
    }
  }

  function serializeCommand(cmd, prefix = []) {
    const fullPath = [...prefix, cmd.name()];
    const args = (cmd.registeredArguments || []).map((a) => ({
      name: a.name(),
      required: a.required,
      variadic: a.variadic,
      description: a.description || '',
      usage: a.required
        ? `<${a.name()}${a.variadic ? '...' : ''}>`
        : `[${a.name()}${a.variadic ? '...' : ''}]`,
    }));
    const options = (cmd.options || [])
      .filter((o) => !o.hidden)
      .map((o) => ({
        flags: o.flags,
        description: o.description || '',
        required: Boolean(o.mandatory),
      }));
    const subcommands = (cmd.commands || []).map((sub) =>
      serializeCommand(sub, fullPath)
    );
    return {
      name: cmd.name(),
      aliases: cmd.aliases ? cmd.aliases() : [],
      fullCommand: fullPath.join(' '),
      description: cmd.description() || '',
      args,
      options,
      subcommands,
    };
  }

  const root = serializeCommand(program, []);
  return {
    packageName: sdkPkg.name,
    version: sdkPkg.version,
    bin: 'jai-studio',
    globalOptions: root.options,
    groups: root.subcommands,
  };
}

function renderSdkMdx(sdk, locale) {
  const isJa = locale === 'ja';
  const totalMethods = sdk.modules.reduce((acc, m) => acc + m.methods.length, 0);
  const title = isJa ? 'SDK リファレンス (@japan-ai-inc/studio-sdk)' : 'SDK Reference (@japan-ai-inc/studio-sdk)';
  const description = isJa
    ? `@japan-ai-inc/studio-sdk v${sdk.version} の型定義から自動生成された全 ${sdk.modules.length} モジュール・${totalMethods} メソッドのリファレンスです。`
    : `Auto-generated TypeScript SDK reference for @japan-ai-inc/studio-sdk v${sdk.version} covering ${sdk.modules.length} modules and ${totalMethods} methods.`;

  const lines = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `description: ${JSON.stringify(description)}`,
    '---',
    '',
    '{/* Auto-generated by scripts/generate-sdk-cli.mjs. Do not edit manually. */}',
    '',
    isJa
      ? `\`${sdk.packageName}\` **v${sdk.version}** の TypeScript 型定義（\`.d.ts\`）から自動生成された API リファレンスです。`
      : `Auto-generated from the TypeScript declaration files (\`.d.ts\`) of \`${sdk.packageName}\` **v${sdk.version}**.`,
    '',
    '```bash',
    `npm install ${sdk.packageName}`,
    '```',
    '',
    '```ts',
    `import { createClient } from '${sdk.packageName}';`,
    '',
    'const client = createClient({',
    '  apiKey: process.env.JAPAN_AI_API_KEY!,',
    '});',
    '```',
    '',
    isJa ? '## モジュール一覧' : '## Modules',
    '',
    isJa
      ? '| プロパティ | クラス | メソッド数 |'
      : '| Property | Class | Methods |',
    '| --- | --- | --- |',
  ];

  for (const mod of sdk.modules) {
    lines.push(
      `| \`client.${mod.property}\` | \`${mod.className}\` | ${mod.methods.length} |`
    );
  }
  lines.push('');

  for (const mod of sdk.modules) {
    lines.push(`## \`client.${mod.property}\` (${mod.className})`);
    lines.push('');
    lines.push(
      isJa
        ? '| メソッド | シグネチャ | 説明 |'
        : '| Method | Signature | Description |'
    );
    lines.push('| --- | --- | --- |');
    for (const m of mod.methods) {
      const sig = `\`${escapeMdxCell(m.signature)}\``;
      const doc = m.doc ? escapeMdxCell(m.doc) : '—';
      lines.push(`| \`${m.name}\` | ${sig} | ${doc} |`);
    }
    lines.push('');
  }

  return `${lines.join('\n').trim()}\n`;
}

function flattenCommands(cmd, out = []) {
  if (cmd.subcommands.length === 0) {
    out.push(cmd);
  } else {
    for (const sub of cmd.subcommands) {
      flattenCommands(sub, out);
    }
  }
  return out;
}

function renderCliMdx(cli, locale) {
  const isJa = locale === 'ja';
  const leafCount = cli.groups.reduce(
    (acc, g) => acc + flattenCommands(g).length,
    0
  );
  const title = isJa ? 'CLI コマンドリファレンス (jai-studio)' : 'CLI Command Reference (jai-studio)';
  const description = isJa
    ? `@japan-ai-inc/studio-sdk v${cli.version} の Commander コマンドツリーから自動生成された jai-studio CLI（${cli.groups.length} グループ・${leafCount} コマンド）のリファレンスです。`
    : `Auto-generated jai-studio CLI command tree reference from @japan-ai-inc/studio-sdk v${cli.version} (${cli.groups.length} groups, ${leafCount} commands).`;

  const lines = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `description: ${JSON.stringify(description)}`,
    '---',
    '',
    '{/* Auto-generated by scripts/generate-sdk-cli.mjs. Do not edit manually. */}',
    '',
    isJa
      ? `\`${cli.packageName}\` **v${cli.version}** の CLI コマンドツリーから自動生成された \`jai-studio\` リファレンスです。`
      : `Auto-generated from the Commander CLI tree of \`${cli.packageName}\` **v${cli.version}**.`,
    '',
    '```bash',
    `npx ${cli.packageName} --help`,
    '# or install globally:',
    `npm install -g ${cli.packageName}`,
    'jai-studio --help',
    '```',
    '',
    isJa ? '## グローバルオプション' : '## Global Options',
    '',
    isJa ? '| フラグ | 説明 |' : '| Flag | Description |',
    '| --- | --- |',
  ];

  for (const opt of cli.globalOptions) {
    lines.push(`| \`${escapeMdxCell(opt.flags)}\` | ${escapeMdxCell(opt.description)} |`);
  }
  lines.push('');

  for (const group of cli.groups) {
    lines.push(`## \`${group.fullCommand}\``);
    lines.push('');
    if (group.description) {
      lines.push(escapeMdxCell(group.description));
      lines.push('');
    }
    const leaves = flattenCommands(group);
    for (const cmd of leaves) {
      const argStr = cmd.args.map((a) => a.usage).join(' ');
      const usage = argStr ? `${cmd.fullCommand} ${argStr}` : cmd.fullCommand;
      lines.push(`### \`${cmd.fullCommand}\``);
      lines.push('');
      if (cmd.description) {
        lines.push(escapeMdxCell(cmd.description));
        lines.push('');
      }
      lines.push('```bash');
      lines.push(usage);
      lines.push('```');
      lines.push('');
      if (cmd.options.length > 0) {
        lines.push(isJa ? '| オプション | 説明 |' : '| Option | Description |');
        lines.push('| --- | --- |');
        for (const opt of cmd.options) {
          lines.push(
            `| \`${escapeMdxCell(opt.flags)}\` | ${escapeMdxCell(opt.description)} |`
          );
        }
        lines.push('');
      }
    }
  }

  return `${lines.join('\n').trim()}\n`;
}

function updateReferenceMeta(locale) {
  const refDir = path.join(REPO_ROOT, 'content', locale, 'developers/reference');
  const metaPath = path.join(refDir, 'meta.json');
  if (fs.existsSync(metaPath)) {
    const existing = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    if (Array.isArray(existing.pages) && existing.pages.includes('sdk') && existing.pages.includes('cli')) {
      return;
    }
  }
  const existing = fs.existsSync(metaPath)
    ? JSON.parse(fs.readFileSync(metaPath, 'utf8'))
    : {
        title: locale === 'ja' ? 'リファレンス (API / SDK / CLI)' : 'Reference (API / SDK / CLI)',
        defaultOpen: true,
        pages: ['index'],
      };
  const rest = (existing.pages || []).filter((p) => !['index', 'sdk', 'cli', '---SDK & CLI---'].includes(p));
  const meta = {
    ...existing,
    pages: ['index', '---SDK & CLI---', 'sdk', 'cli', ...rest],
  };
  fs.writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
}

const sdk = parseSdkFromDts();
const cli = parseCliTree();

fs.mkdirSync(GENERATED_DIR, { recursive: true });
fs.writeFileSync(
  path.join(GENERATED_DIR, 'sdk-manifest.json'),
  `${JSON.stringify(sdk, null, 2)}\n`,
  'utf8'
);
fs.writeFileSync(
  path.join(GENERATED_DIR, 'cli-manifest.json'),
  `${JSON.stringify(cli, null, 2)}\n`,
  'utf8'
);

for (const locale of ['ja', 'en']) {
  const refDir = path.join(REPO_ROOT, 'content', locale, 'developers/reference');
  fs.mkdirSync(refDir, { recursive: true });
  fs.writeFileSync(path.join(refDir, 'sdk.mdx'), renderSdkMdx(sdk, locale), 'utf8');
  fs.writeFileSync(path.join(refDir, 'cli.mdx'), renderCliMdx(cli, locale), 'utf8');
  updateReferenceMeta(locale);
}

const methodCount = sdk.modules.reduce((acc, m) => acc + m.methods.length, 0);
const cmdCount = cli.groups.reduce((acc, g) => acc + flattenCommands(g).length, 0);
console.log(
  `[sdk-cli] Generated SDK (${sdk.modules.length} modules, ${methodCount} methods) & CLI (${cli.groups.length} groups, ${cmdCount} commands) from ${sdk.packageName}@${sdk.version}`
);
