# JAPAN AI Docs — Authoring & Agent Guidelines

This repository is the source of truth for **docs.japan-ai.co.jp**, built with Fumadocs (Next.js) and deployed on Vercel.
These rules apply equally to human contributors and AI agents.

## Repository Layout

- `content/ja/` — Japanese documentation (default locale, served at `/...`)
- `content/en/` — English documentation (served at `/en/...`)
- `content/*/reference/` — **Auto-generated** reference pages from `https://api.japan-ai.co.jp/api/swagger.json` and `@japan-ai-inc/studio-sdk` (OpenAPI, SDK, CLI). Do not edit manually; run `npm run generate:reference` instead.
- `site/` — Fumadocs Next.js application
- `scripts/` — OpenAPI reference generation and doc integrity checks

## Authoring Rules

1. **Standard MDX only**: Never use GitBook-specific syntax (`{% hint %}`, `<table data-view="cards">`, etc.).
   - Use `<Callout type="info | warn | error">...</Callout>` for callouts.
   - Use `<Cards><Card title="..." description="..." href="..." /></Cards>` for navigation cards.
2. **Frontmatter required**: Every `.mdx` file must start with YAML frontmatter containing `title` (and `description` whenever possible). Do not repeat `# title` as an H1 in the body.
3. **Clean internal links**: Link to routes without `.md`/`.mdx` extensions (e.g., `/getting-started/studio-overview` for Japanese, `/en/getting-started/studio-overview` for English).
4. **Bilingual parity**: Keep `content/ja/` and `content/en/` in sync. When adding or editing a page, update both locales in the same PR.
5. **Public-safe content only**: Never include internal admin URLs, staging domains, internal Slack links, secrets, or unpublished customer data.
6. **Verify before opening a PR**: Run `npm run check:docs` and `npm run typecheck`.

## Review & Ownership Workflow

- Directory owners (PdM / EM per area) are defined in `.github/CODEOWNERS`.
- **CS / non-engineering requests**: Submit a request via Studio or Slack with the ticket link and desired change → an agent opens a draft PR → review via the Vercel preview URL → the area owner approves and merges.
- **Agent consumption**: Every page is served as Markdown at `<url>.md` (and via `Accept: text/markdown`), with site-wide indexes at `/llms.txt` and `/llms-full.txt`, and a Streamable HTTP MCP server at `https://docs.japan-ai.co.jp/api/mcp` (`list_docs`, `search_docs`, `get_doc`, `list_api_endpoints`).
