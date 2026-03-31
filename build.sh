#!/bin/bash
# Build script — generates site-config.js from Netlify environment variables.
# Runs at deploy time via netlify.toml [build] command.

CONFIG_FILE="site-config.js"

cat > "$CONFIG_FILE" << JSEOF
// Auto-generated at build time — do NOT commit this file.
window.SITE_CONFIG = {
  agentId: "${ELEVENLABS_AGENT_ID:-__AGENT_ID_HERE__}",
  demoUser: "${DEMO_USER:-}",
  demoPassHash: "${DEMO_PASS_HASH:-}"
};
JSEOF

echo "Generated $CONFIG_FILE"
