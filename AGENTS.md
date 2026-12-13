# AGENTS.md — JAPAN AI Documentation

This repository is the single source of truth for **https://docs.japan-ai.co.jp/**.

## Information Architecture (6 Top-Level Domains + Home Portal)

All documentation lives under `content/ja/` (Japanese, default at `/`) and `content/en/` (English, at `/en/`), organized into 6 Fumadocs root domains:

| Domain | Path | Scope |
| --- | --- | --- |
| **Platform** | `content/*/platform/` | Shared foundation: Models, Datasets (RAG), external connections, MCP, IAM/permissions, API keys, secrets, usage/credits, limits, release notes |
| **Agent** | `content/*/agent/` | Conversational chat, Agent creation & tuning, Skills, Tools, Memory, Canvas, client surfaces |
| **Workflow & Tasks** | `content/*/automation/` | Workflows (nodes, triggers, variables, drafts, publish, run history) and Scheduled Tasks |
| **Studio** | `content/*/studio/` | Projects, Custom Objects, Storage, Studio Pages, app distribution & Marketplace, hands-on labs |
| **Speech** | `content/*/speech/` | Transcription, AI meeting minutes/summaries, Meeting Bot, terminology libraries, finetuning, Voice Agent |
| **Developers** | `content/*/developers/` | Dev guides, Hosted Page Runtime, Object SQL, CLI/API guides, Docs MCP, and auto-generated OpenAPI/SDK/CLI references |

## Key Directories

- `content/*/developers/reference/` — **Auto-generated** reference pages from `https://api.japan-ai.co.jp/api/swagger.json` and `@japan-ai-inc/studio-sdk` (OpenAPI grouped by product domain, SDK, CLI). Do not edit manually; run `npm run generate:reference` instead.
- `site/` — Next.js + Fumadocs site deployed to Vercel.
- `site/src/lib/legacy-redirects.mjs` — Permanent 301 redirects for pre-refactor URLs.
- `scripts/` — OpenAPI & SDK/CLI generators (`generate-openapi.mjs`, `generate-sdk-cli.mjs`) and integrity checker (`check-docs.mjs`).
- `DOCS_ROADMAP.md` — Planned content backlog per Squad for upcoming domain guides.

## Authoring Rules

1. **Single source of truth**: Avoid duplicating cross-cutting guides across domains. Put shared governance/connections in `platform/`, Agent/Skills/Tools usage in `agent/`, Workflow & Scheduled Tasks in `automation/`, and Project/App assembly in `studio/`, then cross-link.
2. **Bilingual parity**: Keep `content/ja/` and `content/en/` in sync. When adding or renaming a page, update both locales and the domain's `meta.json`.
3. **Standard MDX only**: Use standard Markdown/MDX and Fumadocs components (`<Callout>`, `<Cards>`, `<Card>`). Do not introduce GitBook syntax (`{% hint %}`, `data-view="cards"`).
4. **Validation before PR**: Always run:
   ```bash
   npm run check:docs
   npm run typecheck
   npm run build
   ```
5. **Agent consumption**: Every page is served as Markdown at `<url>.md` (and via `Accept: text/markdown`), with site-wide indexes at `/llms.txt` and `/llms-full.txt`, and a Streamable HTTP MCP server at `https://docs.japan-ai.co.jp/api/mcp` (`list_docs`, `search_docs`, `get_doc`, `list_api_endpoints`).
