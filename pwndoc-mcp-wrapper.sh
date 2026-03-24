#!/bin/bash

# --- Configuration (Error Checking) ---

if [ -z "$PWNDOC_USER" ] || [ -z "$PWNDOC_PASS" ] || [ -z "$PWNDOC_URL" ]; then
  echo "Error: PWNDOC_USER, PWNDOC_PASS and PWNDOC_URL environment variables must be set." >&2
  exit 1
fi

# --- Execute Docker with Credentials ---

echo "Starting MCP server..." >&2

# Run the MCP container, passing the PWNDOC_URL, PWNDOC_USER, and PWNDOC_PASS
# The -i flag is essential for the StdioServerTransport to work.
# The --rm flag cleans up the container after it exits.
docker run --rm -i \
  -e PWNDOC_URL="$PWNDOC_URL" \
  -e PWNDOC_USER="$PWNDOC_USER" \
  -e PWNDOC_PASS="$PWNDOC_PASS" \
  -e "NODE_TLS_REJECT_UNAUTHORIZED=0" \
  pwndoc-mcp