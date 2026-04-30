import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const transport = new StdioClientTransport({
  command: "node",
  args: ["dist/index.js"],
  env: {
    ...process.env,
    PWNDOC_URL: process.env.PWNDOC_URL || "https://example.test",
    PWNDOC_USER: process.env.PWNDOC_USER || "user",
    PWNDOC_PASS: process.env.PWNDOC_PASS || "pass",
  },
});

const client = new Client({
  name: "pwndoc-mcp-smoke",
  version: "1.0.0",
});

try {
  await client.connect(transport);

  const tools = await client.listTools();
  assert(tools.tools.length > 0, "Expected at least one registered MCP tool.");
  assert(
    tools.tools.some((tool) => tool.name === "login"),
    "Expected the login tool to be registered.",
  );

  const logoutResult = await client.callTool({ name: "logout" });
  assert(!logoutResult.isError, "Expected logout without arguments to succeed.");

  const listAuditsResult = await client.callTool({ name: "list_audits" });
  assert(listAuditsResult.isError, "Expected list_audits without login to return a tool error.");

  const listAuditsText = listAuditsResult.content.find((item) => item.type === "text")?.text || "";
  assert(
    listAuditsText.includes("Not authenticated. Call the 'login' tool first."),
    "Expected list_audits to fail on authentication, not missing arguments.",
  );

  console.log(
    JSON.stringify(
      {
        toolCount: tools.tools.length,
        zeroArgCalls: {
          logout: "ok",
          list_audits: "auth_error",
        },
      },
      null,
      2,
    ),
  );
} finally {
  await client.close();
}
