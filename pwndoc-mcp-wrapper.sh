#!/bin/bash

PWNDOC_ENV_FILE="${PWNDOC_ENV_FILE:-$HOME/.pwndoc-mcp.env}"

# Load pwndoc variables from a dedicated env file when available.
# If loading fails, fall back to the current process environment.
if [ -f "$PWNDOC_ENV_FILE" ]; then
  set -a
  if ! . "$PWNDOC_ENV_FILE"; then
    echo "Warning: Failed to load $PWNDOC_ENV_FILE. Falling back to existing environment variables." >&2
  fi
  set +a
fi

# --- Configuration (Error Checking) ---

if [ -z "$PWNDOC_USER" ] || [ -z "$PWNDOC_PASS" ] || [ -z "$PWNDOC_URL" ]; then
  echo "Error: PWNDOC_USER, PWNDOC_PASS and PWNDOC_URL must be set via $PWNDOC_ENV_FILE or the current environment." >&2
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
