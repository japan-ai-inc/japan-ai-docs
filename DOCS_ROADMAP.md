# JAPAN AI Documentation Content Roadmap

This backlog tracks planned documentation pages for each domain as squads fill in content on top of the unified 6-domain IA (`Platform`, `Agent`, `Workflow & Tasks`, `Studio`, `Speech`, `Developers`).

Keep the public site clean: do **not** publish empty "Coming soon" stub pages in `content/`. Pick an item below, write the guide in `content/ja/` and `content/en/`, register it in the domain's `meta.json`, and open a PR.

## Platform (`content/*/platform/`) — Owner: Account / Data / Runtime / SRE
- [ ] **Platform Overview & Product Selection Guide** (when to use Agent vs. Workflow & Tasks vs. Studio vs. Speech)
- [ ] **Models & Domestic Region Guide** (JAI Auto, supported frontier models, data residency / ZDR policy)
- [ ] **IAM & Organization Management** (SSO / SAML, roles, JRN / permission groups, enterprise security)
- [ ] **Organization Data Connectors** (Google Drive, SharePoint, Box, Slack, Kintone RAG ingestion)
- [ ] **Plans, Credits & Billing Governance** (plan tiers, seat management, credit consumption overview)

## Agent (`content/*/agent/`) — Owner: AgentX / Client / Growth
- [ ] **JAPAN AI Chat Quickstart** (everyday chat, model switcher, file upload, web search, deep research)
- [ ] **Canvas** (Slide generation, image generation, artifacts editing & sharing)
- [ ] **Tools & Plugins Catalog Guide** (discovering and enabling 600+ built-in tools & MCP tools)
- [ ] **Client Surfaces** (Desktop app, Mobile iOS/Android, Browser extension, Slack / Teams / LINE integration)

## Workflow & Tasks (`content/*/automation/`) — Owner: Channel / Studio
- [ ] **Standalone Workflows & Channel Triggers** (Webhook, iframe, external event triggers outside Studio)
- [ ] **Conversation Flows Guide** (designing & binding structured conversation flows)

## Speech (`content/*/speech/`) — Owner: Voice Squad
- [ ] **Transcription & AI Meeting Minutes Quickstart** (uploading audio, live recording, summary templates)
- [ ] **Meeting Bot Setup** (Zoom / Google Meet / Microsoft Teams auto-join)
- [ ] **Terminology Libraries Guide** (creating & sharing company glossaries)
- [ ] **Voice Agent & Realtime Session Guide** (configuring voice agents and browser sessions)

## Developers (`content/*/developers/`) — Owner: Channel / Studio SDK / Runtime
- [ ] **Public API Quickstart** (authentication, pagination, rate limits across non-Studio APIs)
- [ ] **JAI Code Guide** *(when ready for external publication)*

## Future Domain Candidate: Solutions (`/solutions`) — Owner: Solutions Area
- [ ] Vertical solution manuals (**Sales**, **Marketing**, **HR**, **CS**, **Knowledge**) — promote to a 7th top-level root tab once guides are ready.
