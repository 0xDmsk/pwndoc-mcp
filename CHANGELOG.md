# Changelog

## Unreleased

- Fixed MCP zero-argument tool calls by treating omitted `arguments` as an empty object instead of failing the request.
- Added a `smoke:stdio` verification script to exercise tool discovery and zero-argument tool calls over stdio.
- Updated the wrapper to load credentials from `~/.pwndoc-mcp.env` when present and fall back to existing `PWNDOC_*` environment variables if the file is missing or cannot be loaded.
