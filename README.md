# Agent2Day

Agent2Day is an AI-assisted Thai technology news platform built as a portfolio-grade monorepo. It combines editorial automation, a protected ingestion API, an editorial frontend, a server-rendered public frontend, reusable TypeScript libraries, Firebase security rules, and a sanitized n8n workflow.

> This repository is a sanitized public snapshot. Production credentials, deployment history, internal runbooks, infrastructure identifiers, and private Git history are intentionally excluded.

## Architecture

```mermaid
flowchart TD
  S[RSS sources] --> N[n8n editorial workflow]
  N -->|authenticated ingest| A[Express API server]
  A --> F[(Firebase / Firestore)]
  A --> R[(Cloudflare R2)]
  E[React editorial frontend] --> A
  P[Next.js public frontend] --> A
```

The API server owns authentication, article ingestion, editorial endpoints, SEO feeds, provider integrations, and media upload orchestration. The React/Vite application provides the editorial workspace. The Next.js application renders the public reading experience and fetches public content through the API. Shared packages keep schemas, API clients, database access, and article presentation logic consistent across applications.

## Features

- AI-assisted news selection, summarization, translation, rewriting, image prompting, and TTS planning
- Authenticated article ingestion and export endpoints
- Editorial dashboard with draft, news, ads, affiliate, RSS, analytics, and AI playground views
- Public article, category, deep-dive, SEO, RSS, sitemap, robots, and `llms.txt` routes
- Firebase Authentication, Firestore, and Storage integration
- Cloudflare R2 media upload support
- Rate limiting, security headers, structured logging, and input validation
- Server-rendered Next.js public frontend plus React/Vite editorial frontend
- Reusable TypeScript libraries and automated tests
- Importable n8n workflow with environment-based secrets only

## Tech stack

- TypeScript, Node.js 22, Express 5
- React 19, Vite 6, Tailwind CSS 4
- Next.js 16
- Firebase Admin SDK, Firebase Authentication, Firestore, Firebase Storage
- Cloudflare R2 and n8n
- Zod, Pino, TanStack Query
- OpenRouter, Gemini, and GitHub Models integrations

## Repository layout

- `artifacts/api-server` — Express API and server-side integrations
- `artifacts/th-ai-news` — React/Vite editorial and public SPA
- `artifacts/agent2day-public-next` — Next.js public frontend
- `lib` — shared API, schema, database, and presentation packages
- `n8n` — sanitized editorial automation workflow
- `firestore.rules`, `storage.rules` — Firebase security rules
- `.env.example` — placeholders for local configuration

## Local setup

Requirements: Node.js 22 and npm.

1. Clone this repository.
2. Copy `.env.example` to `.env`.
3. Replace placeholders with credentials from your own development accounts. Never commit `.env`.
4. Run `npm ci`.
5. Start the API with `npm run dev`.
6. Start the React frontend with `npm run dev:frontend`.
7. Optionally start Next.js with `npm run dev:public-next`.

Default local endpoints are API `http://localhost:3000`, Vite `http://localhost:5173`, and Next.js `http://localhost:3100`. The canonical metadata URL remains the public Agent2Day domain by design.

## Validation

```bash
npm run typecheck
npm test
npm run build
```

## n8n workflow

Import `n8n/agent2day-news-ingest-phase1.json` into your own n8n instance and configure the environment variables listed in `.env.example`. The export contains no credential objects, execution data, pinned data, instance IDs, or production webhook URLs.

## Security

See [SECURITY.md](SECURITY.md). Use development-only credentials, apply least privilege, review Firebase rules, and rotate any credential that is accidentally exposed.

## Portfolio note

This snapshot demonstrates Agent2Day's architecture and implementation without publishing production secrets or operational documentation. It is not a production deployment bundle.
