# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

MCP (Model Context Protocol) server that provides programmatic access to pwndoc-ng and pwndoc APIs. It exposes 46 tools for managing audits, vulnerabilities, clients, companies, users, templates, and settings through the MCP stdio transport.

## Build & Run Commands

```bash
npm install          # Install dependencies
npm run build        # Compile TypeScript to dist/
npm run dev          # Run development server (tsx, direct TS execution)
npm start            # Run production server (node dist/index.js)
```

Docker:
```bash
docker build -t pwndoc-mcp .
./pwndoc-mcp-wrapper.sh   # Requires PWNDOC_USER, PWNDOC_PASS, PWNDOC_URL env vars
```

There are no tests or linting configured.

## Architecture

The entire server lives in a single file: `src/index.ts`.

**Structure within index.ts:**
1. **`buildBody()` helper** — Filters out undefined fields from request payloads so update tools only send fields the caller actually provided.
2. **`pwndocRequest()` helper** — Central HTTP client for all pwndoc API calls. Handles JSON and FormData payloads, JWT auth via Cookie header. Includes an auth guard that rejects calls when not logged in.
3. **Tool definitions** — `ListToolsRequestSchema` handler declaring all 46 tools with JSON Schema input validation.
4. **Tool implementations** — `CallToolRequestSchema` handler. Login/logout are handled before the main switch since they manage the auth token directly (bypassing the auth guard in `pwndocRequest`). All other tools go through the switch statement.
5. **Server init** — StdioServerTransport setup.

**Key patterns:**
- Module-level `PWNDOC_TOKEN` variable stores JWT after `login` tool is called
- `PWNDOC_URL` read from environment (default: `https://host.docker.internal:8443`)
- All tool responses use `{ content: [{ type: "text", text: ... }], isError?: boolean }` format
- File uploads (images, audit imports, templates) use `form-data` library with FormData payloads and require filesystem access — when running in Docker, volumes must be mounted
- ESM project (`"type": "module"` in package.json) with Node16 module resolution
- **Markdown-to-HTML conversion** — The `markdownToHtml()` helper (using the `marked` library) is applied to all rich-text fields: `description`, `observation`, `remediation`, `poc`, and `scope`. This is required because pwndoc-ng's TipTap/ProseMirror rich text editor expects HTML, not raw Markdown. The helper is idempotent: if the input already contains HTML tags it is returned unchanged. Plain-value fields (`title`, `category`, `references`, `cvssv3`, `remediationComplexity`, `priority`) are never converted.
- **Finding/audit-specific fields** — `poc` (Proofs tab), `scope` (Affected Assets, Details tab), `cvssv3` (CVSS v3.1 vector string), `remediationComplexity` (1=Easy, 2=Medium, 3=Complex), and `priority` (1=Low, 2=Medium, 3=High, 4=Urgent) are supported by `add_vulnerability_to_audit` and `update_finding_in_audit`. `cvssv3` is also available on the database tools (`create_vulnerability_in_database`, `update_vulnerability`). All new fields are optional.

**Tool categories:** Authentication (2), Audits (10), Clients (4), Companies (4), Vulnerabilities (5), Users (4), Templates (4), Data/Reference Lists (8), Images (1), Settings/Profile (4)

## Environment Variables

- `PWNDOC_URL` — pwndoc-ng instance URL
- `PWNDOC_USER` — Admin username (used by login tool)
- `PWNDOC_PASS` — Admin password (used by login tool)
- `NODE_TLS_REJECT_UNAUTHORIZED=0` — Used in Docker wrapper for self-signed certs
