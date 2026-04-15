import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import * as fs from "fs";
import * as path from "path";
import FormData from "form-data";
import { marked } from "marked";

// Configuration
const PWNDOC_URL = process.env.PWNDOC_URL || "https://host.docker.internal:8443";
let PWNDOC_TOKEN: string | null = null; // Will be set after login

// Helper to convert Markdown to HTML for TipTap/ProseMirror rich text fields.
// If the text already contains HTML tags, it is returned unchanged (idempotent).
function markdownToHtml(text: string): string {
  if (!text) return text;
  if (/<[a-z][\s\S]*>/i.test(text)) return text;
  return marked.parse(text, { async: false }) as string;
}

// Helper to build request body with only defined fields
function buildBody(fields: Record<string, any>): Record<string, any> {
  const body: Record<string, any> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) {
      body[key] = value;
    }
  }
  return body;
}

// Helper function to make API requests
async function pwndocRequest(
  endpoint: string,
  method: string = "GET",
  body?: any
) {
  if (!PWNDOC_TOKEN) {
    throw new Error("Not authenticated. Call the 'login' tool first.");
  }

  const headers: Record<string, string> = {
    Cookie: `token=JWT ${PWNDOC_TOKEN}`,
  };
  let bodyToSend: any;

  if (body instanceof FormData) {
    bodyToSend = body;
  } else if (body) {
    headers["Content-Type"] = "application/json";
    bodyToSend = JSON.stringify(body);
  }

  const response = await fetch(`${PWNDOC_URL}/api${endpoint}`, {
    method,
    headers,
    body: bodyToSend,
  });

  if (!response.ok) {
    let errorDetail = `API request failed: ${response.status} ${response.statusText}`;
    try {
      const errorBody = await response.json();
      if (errorBody && errorBody.message) {
        errorDetail += ` - Details: ${errorBody.message}`;
      } else if (errorBody) {
        errorDetail += ` - Details: ${JSON.stringify(errorBody)}`;
      }
    } catch (jsonError) {
      // If response is not JSON, try to get text
      try {
        const errorText = await response.text();
        if (errorText) {
          errorDetail += ` - Response: ${errorText}`;
        }
      } catch (textError) {
        // Cannot read response body
      }
    }
    throw new Error(errorDetail);
  }

  const contentType = response.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    return await response.json();
  }
  return null;
}

// Create MCP server
const server = new Server(
  {
    name: "pwndoc-ng",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "list_audits",
        description: "List all audits/pentests in pwndoc-ng",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "get_audit",
        description: "Get details of a specific audit by ID",
        inputSchema: {
          type: "object",
          properties: {
            audit_id: {
              type: "string",
              description: "The ID of the audit to retrieve",
            },
          },
          required: ["audit_id"],
        },
      },
      {
        name: "create_audit",
        description: "Create a new audit/pentest",
        inputSchema: {
          type: "object",
          properties: {
            name: {
              type: "string",
              description: "Name of the audit",
            },
            language: {
              type: "string",
              description: "Language (e.g., 'en', 'fr')",
              default: "en",
            },
            auditType: {
              type: "string",
              description: "The type of audit to create",
              default: "Penetration Testing Report",
            },
          },
          required: ["name"],
        },
      },
      {
        name: "list_vulnerabilities",
        description: "List all vulnerabilities in the database",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "add_vulnerability_to_audit",
        description: "Add a new vulnerability to an audit",
        inputSchema: {
          type: "object",
          properties: {
            audit_id: {
              type: "string",
              description: "The ID of the audit to add the issue to",
            },
            title: {
              type: "string",
              description: "Title of the vulnerability",
            },
            category: {
              type: "string",
              description: "Vulnerability category (Web, Infra, Cloud, API, etc.)",
            },
            description: {
              type: "string",
              description: "Description of the vulnerability (supports Markdown, auto-converted to HTML)",
            },
            observation: {
              type: "string",
              description: "Impact of the vulnerability (supports Markdown, auto-converted to HTML)",
            },
            remediation: {
              type: "string",
              description: "Remediation steps (supports Markdown, auto-converted to HTML)",
            },
            references: {
              type: "array",
              description: "A list of references",
              items: {
                type: "string",
              },
            },
            poc: {
              type: "string",
              description: "Proof of concept / evidence for the vulnerability (supports Markdown, auto-converted to HTML)",
            },
            scope: {
              type: "string",
              description: "Affected assets/scope (supports Markdown, auto-converted to HTML)",
            },
            cvssv3: {
              type: "string",
              description: "CVSS v3.1 vector string (e.g. 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:L')",
            },
            remediationComplexity: {
              type: "number",
              description: "Remediation difficulty: 1=Easy, 2=Medium, 3=Complex",
            },
            priority: {
              type: "number",
              description: "Priority: 1=Low, 2=Medium, 3=High, 4=Urgent",
            },
          },
          required: ["title", "category", "description", "observation", "remediation", "references"],
        },
      },
      {
        name: "generate_report",
        description: "Generate a DOCX report for an audit",
        inputSchema: {
          type: "object",
          properties: {
            audit_id: {
              type: "string",
              description: "The audit ID to generate report for",
            },
          },
          required: ["audit_id"],
        },
      },
      {
        name: "list_clients",
        description: "List all clients",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "create_client",
        description: "Create a new client",
        inputSchema: {
          type: "object",
          properties: {
            name: {
              type: "string",
              description: "Name of the client",
            },
            contact: {
              type: "string",
              description: "Contact person for the client",
            },
            email: {
              type: "string",
              description: "Email of the client",
            },
            phone: {
              type: "string",
              description: "Phone number of the client",
            },
          },
          required: ["name"],
        },
      },
      {
        name: "get_client",
        description: "Get a client by ID",
        inputSchema: {
          type: "object",
          properties: {
            client_id: {
              type: "string",
              description: "The ID of the client to retrieve",
            },
          },
          required: ["client_id"],
        },
      },
      {
        name: "update_client",
        description: "Update a client",
        inputSchema: {
          type: "object",
          properties: {
            client_id: {
              type: "string",
              description: "The ID of the client to update",
            },
            name: {
              type: "string",
              description: "New name for the client",
            },
            contact: {
              type: "string",
              description: "New contact person for the client",
            },
            email: {
              type: "string",
              description: "New email for the client",
            },
            phone: {
              type: "string",
              description: "New phone number for the client",
            },
          },
          required: ["client_id"],
        },
      },
      {
        name: "list_companies",
        description: "List all companies",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "create_company",
        description: "Create a new company",
        inputSchema: {
          type: "object",
          properties: {
            name: {
              type: "string",
              description: "Name of the company",
            },
          },
          required: ["name"],
        },
      },
      {
        name: "get_company",
        description: "Get a company by ID",
        inputSchema: {
          type: "object",
          properties: {
            company_id: {
              type: "string",
              description: "The ID of the company to retrieve",
            },
          },
          required: ["company_id"],
        },
      },
      {
        name: "update_company",
        description: "Update a company",
        inputSchema: {
          type: "object",
          properties: {
            company_id: {
              type: "string",
              description: "The ID of the company to update",
            },
            name: {
              type: "string",
              description: "New name for the company",
            },
          },
          required: ["company_id"],
        },
      },
      {
        name: "list_roles",
        description: "List all roles",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "list_languages",
        description: "List all languages",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "list_vulnerability_categories",
        description: "List all vulnerability categories",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "list_vulnerability_types",
        description: "List all vulnerability types",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "list_sections",
        description: "List all sections",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "list_remediation_complexities",
        description: "List all remediation complexities",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "list_cvss_v3_1_vectors",
        description: "List all CVSS v3.1 vectors",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "list_custom_fields",
        description: "List all custom fields",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "get_vulnerability",
        description: "Get a vulnerability by ID",
        inputSchema: {
          type: "object",
          properties: {
            vulnerability_id: {
              type: "string",
              description: "The ID of the vulnerability to retrieve",
            },
          },
          required: ["vulnerability_id"],
        },
      },
      {
        name: "update_vulnerability",
        description: "Update a vulnerability",
        inputSchema: {
          type: "object",
          properties: {
            vulnerability_id: {
              type: "string",
              description: "The ID of the vulnerability to update",
            },
            title: {
              type: "string",
              description: "New title for the vulnerability",
            },
            category: {
              type: "string",
              description: "New category for the vulnerability",
            },
            description: {
              type: "string",
              description: "New description for the vulnerability (supports Markdown, auto-converted to HTML)",
            },
            observation: {
              type: "string",
              description: "New observation for the vulnerability (supports Markdown, auto-converted to HTML)",
            },
            remediation: {
              type: "string",
              description: "New remediation for the vulnerability (supports Markdown, auto-converted to HTML)",
            },
            references: {
              type: "array",
              description: "A new list of references",
              items: {
                type: "string",
              },
            },
            cvssv3: {
              type: "string",
              description: "CVSS v3.1 vector string (e.g. 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:L')",
            },
          },
          required: ["vulnerability_id"],
        },
      },
      {
        name: "get_vulnerability_details",
        description: "Get vulnerability details by ID",
        inputSchema: {
          type: "object",
          properties: {
            vulnerability_id: {
              type: "string",
              description: "The ID of the vulnerability to retrieve details for",
            },
          },
          required: ["vulnerability_id"],
        },
      },
      {
        name: "list_users",
        description: "List all users",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "create_user",
        description: "Create a new user",
        inputSchema: {
          type: "object",
          properties: {
            username: {
              type: "string",
              description: "Username for the new user",
            },
            firstname: {
              type: "string",
              description: "First name of the new user",
            },
            lastname: {
              type: "string",
              description: "Last name of the new user",
            },
            email: {
              type: "string",
              description: "Email of the new user",
            },
            role: {
              type: "string",
              description: "Role of the new user",
            },
            password: {
              type: "string",
              description: "Password for the new user",
            },
          },
          required: ["username", "firstname", "lastname", "email", "role", "password"],
        },
      },
      {
        name: "get_user",
        description: "Get a user by ID",
        inputSchema: {
          type: "object",
          properties: {
            user_id: {
              type: "string",
              description: "The ID of the user to retrieve",
            },
          },
          required: ["user_id"],
        },
      },
      {
        name: "update_user",
        description: "Update a user",
        inputSchema: {
          type: "object",
          properties: {
            user_id: {
              type: "string",
              description: "The ID of the user to update",
            },
            username: {
              type: "string",
              description: "New username for the user",
            },
            firstname: {
              type: "string",
              description: "New first name for the user",
            },
            lastname: {
              type: "string",
              description: "New last name for the user",
            },
            email: {
              type: "string",
              description: "New email for the user",
            },
            role: {
              type: "string",
              description: "New role for the user",
            },
          },
          required: ["user_id"],
        },
      },
      {
        name: "list_templates",
        description: "List all templates",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "create_template",
        description: "Create a new template",
        inputSchema: {
          type: "object",
          properties: {
            name: {
              type: "string",
              description: "Name of the template",
            },
            description: {
              type: "string",
              description: "Description of the template",
            },
            file: {
              type: "string",
              description: "Path to the template file",
            },
          },
          required: ["name", "description", "file"],
        },
      },
      {
        name: "get_template",
        description: "Get a template by ID",
        inputSchema: {
          type: "object",
          properties: {
            template_id: {
              type: "string",
              description: "The ID of the template to retrieve",
            },
          },
          required: ["template_id"],
        },
      },
      {
        name: "update_template",
        description: "Update a template",
        inputSchema: {
          type: "object",
          properties: {
            template_id: {
              type: "string",
              description: "The ID of the template to update",
            },
            name: {
              type: "string",
              description: "New name for the template",
            },
            description: {
              type: "string",
              description: "New description for the template",
            },
          },
          required: ["template_id"],
        },
      },
      {
        name: "update_audit",
        description: "Update an audit",
        inputSchema: {
          type: "object",
          properties: {
            audit_id: {
              type: "string",
              description: "The ID of the audit to update",
            },
            name: {
              type: "string",
              description: "New name for the audit",
            },
            language: {
              type: "string",
              description: "New language for the audit",
            },
            auditType: {
              type: "string",
              description: "New type for the audit",
            },
          },
          required: ["audit_id"],
        },
      },
      {
        name: "update_finding_in_audit",
        description: "Update a finding in an audit",
        inputSchema: {
          type: "object",
          properties: {
            audit_id: {
              type: "string",
              description: "The ID of the audit",
            },
            finding_id: {
              type: "string",
              description: "The ID of the finding to update",
            },
            title: {
              type: "string",
              description: "New title for the finding",
            },
            category: {
              type: "string",
              description: "New category for the finding",
            },
            description: {
              type: "string",
              description: "New description for the finding (supports Markdown, auto-converted to HTML)",
            },
            observation: {
              type: "string",
              description: "New observation for the finding (supports Markdown, auto-converted to HTML)",
            },
            remediation: {
              type: "string",
              description: "New remediation for the finding (supports Markdown, auto-converted to HTML)",
            },
            references: {
              type: "array",
              description: "A new list of references",
              items: {
                type: "string",
              },
            },
            poc: {
              type: "string",
              description: "Proof of concept / evidence for the finding (supports Markdown, auto-converted to HTML)",
            },
            scope: {
              type: "string",
              description: "Affected assets/scope (supports Markdown, auto-converted to HTML)",
            },
            cvssv3: {
              type: "string",
              description: "CVSS v3.1 vector string (e.g. 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:L')",
            },
            remediationComplexity: {
              type: "number",
              description: "Remediation difficulty: 1=Easy, 2=Medium, 3=Complex",
            },
            priority: {
              type: "number",
              description: "Priority: 1=Low, 2=Medium, 3=High, 4=Urgent",
            },
          },
          required: ["audit_id", "finding_id"],
        },
      },
      {
        name: "delete_finding_from_audit",
        description: "Delete a finding from an audit",
        inputSchema: {
          type: "object",
          properties: {
            audit_id: {
              type: "string",
              description: "The ID of the audit",
            },
            finding_id: {
              type: "string",
              description: "The ID of the finding to delete",
            },
          },
          required: ["audit_id", "finding_id"],
        },
      },
      {
        name: "add_collaborator_to_audit",
        description: "Add a collaborator to an audit",
        inputSchema: {
          type: "object",
          properties: {
            audit_id: {
              type: "string",
              description: "The ID of the audit",
            },
            user_id: {
              type: "string",
              description: "The ID of the user to add as a collaborator",
            },
          },
          required: ["audit_id", "user_id"],
        },
      },
      {
        name: "add_reviewer_to_audit",
        description: "Add a reviewer to an audit",
        inputSchema: {
          type: "object",
          properties: {
            audit_id: {
              type: "string",
              description: "The ID of the audit",
            },
            user_id: {
              type: "string",
              description: "The ID of the user to add as a reviewer",
            },
          },
          required: ["audit_id", "user_id"],
        },
      },
      {
        name: "import_audit",
        description: "Import an audit from a file",
        inputSchema: {
          type: "object",
          properties: {
            file: {
              type: "string",
              description: "Path to the audit file to import",
            },
          },
          required: ["file"],
        },
      },
      {
        name: "create_vulnerability_in_database",
        description: "Create a new vulnerability in the database",
        inputSchema: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description: "Title of the vulnerability",
            },
            category: {
              type: "string",
              description: "Vulnerability category (Web, Infra, Cloud, API, etc.)",
            },
            description: {
              type: "string",
              description: "Description of the vulnerability (supports Markdown, auto-converted to HTML)",
            },
            observation: {
              type: "string",
              description: "Impact of the vulnerability (supports Markdown, auto-converted to HTML)",
            },
            remediation: {
              type: "string",
              description: "Remediation steps (supports Markdown, auto-converted to HTML)",
            },
            references: {
              type: "array",
              description: "A list of references",
              items: {
                type: "string",
              },
            },
            cvssv3: {
              type: "string",
              description: "CVSS v3.1 vector string (e.g. 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:L')",
            },
          },
          required: ["title", "category", "description", "observation", "remediation", "references"],
        },
      },
      {
        name: "upload_image",
        description: "Upload an image",
        inputSchema: {
          type: "object",
          properties: {
            file: {
              type: "string",
              description: "Path to the image file to upload",
            },
          },
          required: ["file"],
        },
      },
      {
        name: "get_settings",
        description: "Get application settings",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "update_settings",
        description: "Update application settings",
        inputSchema: {
          type: "object",
          properties: {
            reportTitle: {
              type: "string",
              description: "New report title",
            },
            reportLogo: {
              type: "string",
              description: "New report logo URL",
            },
          },
          required: [],
        },
      },
      {
        name: "get_my_profile",
        description: "Get current user profile",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "update_my_profile",
        description: "Update current user profile",
        inputSchema: {
          type: "object",
          properties: {
            username: {
              type: "string",
              description: "New username",
            },
            firstname: {
              type: "string",
              description: "New first name",
            },
            lastname: {
              type: "string",
              description: "New last name",
            },
            email: {
              type: "string",
              description: "New email",
            },
          },
          required: [],
        },
      },
      {
        name: "login",
        description: "Login to pwndoc-ng using PWNDOC_USER and PWNDOC_PASS environment variables",
        inputSchema: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "logout",
        description: "Logout from pwndoc-ng",
        inputSchema: {
          type: "object",
          properties: {},
        },
      }
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: argsRaw } = request.params;
  const args: Record<string, any> = argsRaw as Record<string, any>;

  if (!args) {
    throw new Error(`Tool call received without required arguments for tool: ${name}`);
  }

  try {
    // Handle login/logout before auth guard since they manage the token
    if (name === "login") {
      const username = process.env.PWNDOC_USER;
      const password = process.env.PWNDOC_PASS;

      if (!username || !password) {
        throw new Error("PWNDOC_USER and PWNDOC_PASS environment variables must be set.");
      }

      const loginResponse = await fetch(`${PWNDOC_URL}/api/users/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      if (!loginResponse.ok) {
        throw new Error(`Login failed: ${loginResponse.status} ${loginResponse.statusText}`);
      }

      const loginData = await loginResponse.json();
      PWNDOC_TOKEN = loginData.datas.token;

      return {
        content: [{ type: "text", text: "Login successful. Token stored in memory." }],
      };
    }

    if (name === "logout") {
      PWNDOC_TOKEN = null;
      return {
        content: [{ type: "text", text: "Logout successful. Token removed from memory." }],
      };
    }

    switch (name) {
      case "list_audits":
        const audits = await pwndocRequest("/audits");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(audits, null, 2),
            },
          ],
        };

      case "get_audit":
        const audit = await pwndocRequest(`/audits/${args.audit_id}`);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(audit, null, 2),
            },
          ],
        };

      case "create_audit":
        const newAudit = await pwndocRequest("/audits", "POST", buildBody({
          name: args.name,
          language: args.language || "en",
          auditType: args.auditType || "Penetration Testing Report",
        }));
        return {
          content: [
            {
              type: "text",
              text: `Audit created successfully: ${JSON.stringify(newAudit, null, 2)}`,
            },
          ],
        };

      case "list_vulnerabilities":
        const vulns = await pwndocRequest("/vulnerabilities");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(vulns, null, 2),
            },
          ],
        };

      case "add_vulnerability_to_audit":
        const result = await pwndocRequest(
          `/audits/${args.audit_id}/findings`,
          "POST",
          buildBody({
            title: args.title,
            category: args.category,
            description: markdownToHtml(args.description),
            observation: markdownToHtml(args.observation),
            remediation: markdownToHtml(args.remediation),
            references: args.references,
            poc: markdownToHtml(args.poc),
            scope: markdownToHtml(args.scope),
            cvssv3: args.cvssv3,
            remediationComplexity: args.remediationComplexity,
            priority: args.priority,
          }),
        );
        return {
          content: [
            {
              type: "text",
              text: `Vulnerability added to audit: ${JSON.stringify(result, null, 2)}`,
            },
          ],
        };

      case "generate_report":
        const report = await pwndocRequest(
          `/audits/${args.audit_id}/generate`,
          "GET"
        );
        return {
          content: [
            {
              type: "text",
              text: `Report generated. Download URL: ${PWNDOC_URL}/api/audits/${args.audit_id}/report`,
            },
          ],
        };

      case "list_clients":
        const clients = await pwndocRequest("/clients");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(clients, null, 2),
            },
          ],
        };

      case "create_client":
        const newClient = await pwndocRequest("/clients", "POST", buildBody({
          name: args.name,
          contact: args.contact,
          email: args.email,
          phone: args.phone,
        }));
        return {
          content: [
            {
              type: "text",
              text: `Client created successfully: ${JSON.stringify(newClient, null, 2)}`,
            },
          ],
        };

      case "get_client":
        const client = await pwndocRequest(`/clients/${args.client_id}`);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(client, null, 2),
            },
          ],
        };

      case "update_client":
        const updatedClient = await pwndocRequest(`/clients/${args.client_id}`, "PUT", buildBody({
          name: args.name,
          contact: args.contact,
          email: args.email,
          phone: args.phone,
        }));
        return {
          content: [
            {
              type: "text",
              text: `Client updated successfully: ${JSON.stringify(updatedClient, null, 2)}`,
            },
          ],
        };

      case "list_companies":
        const companies = await pwndocRequest("/companies");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(companies, null, 2),
            },
          ],
        };

      case "create_company":
        const newCompany = await pwndocRequest("/companies", "POST", buildBody({
          name: args.name,
        }));
        return {
          content: [
            {
              type: "text",
              text: `Company created successfully: ${JSON.stringify(newCompany, null, 2)}`,
            },
          ],
        };

      case "get_company":
        const company = await pwndocRequest(`/companies/${args.company_id}`);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(company, null, 2),
            },
          ],
        };

      case "update_company":
        const updatedCompany = await pwndocRequest(`/companies/${args.company_id}`, "PUT", buildBody({
          name: args.name,
        }));
        return {
          content: [
            {
              type: "text",
              text: `Company updated successfully: ${JSON.stringify(updatedCompany, null, 2)}`,
            },
          ],
        };

      case "list_roles":
        const roles = await pwndocRequest("/data/roles");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(roles, null, 2),
            },
          ],
        };

      case "list_languages":
        const languages = await pwndocRequest("/data/languages");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(languages, null, 2),
            },
          ],
        };

      case "list_vulnerability_categories":
        const vulnerabilityCategories = await pwndocRequest("/data/vulnerability-categories");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(vulnerabilityCategories, null, 2),
            },
          ],
        };

      case "list_vulnerability_types":
        const vulnerabilityTypes = await pwndocRequest("/data/vulnerability-types");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(vulnerabilityTypes, null, 2),
            },
          ],
        };

      case "list_sections":
        const sections = await pwndocRequest("/data/sections");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(sections, null, 2),
            },
          ],
        };

      case "list_remediation_complexities":
        const remediationComplexities = await pwndocRequest("/data/remediation-complexity");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(remediationComplexities, null, 2),
            },
          ],
        };

      case "list_cvss_v3_1_vectors":
        const cvssV31Vectors = await pwndocRequest("/data/cvss-v3-1-vectors");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(cvssV31Vectors, null, 2),
            },
          ],
        };

      case "list_custom_fields":
        const customFields = await pwndocRequest("/data/custom-fields");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(customFields, null, 2),
            },
          ],
        };

      case "get_vulnerability":
        const vulnerability = await pwndocRequest(`/vulnerabilities/${args.vulnerability_id}`);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(vulnerability, null, 2),
            },
          ],
        };

      case "update_vulnerability":
        const updatedVulnerability = await pwndocRequest(`/vulnerabilities/${args.vulnerability_id}`, "PUT", buildBody({
          title: args.title,
          category: args.category,
          description: markdownToHtml(args.description),
          observation: markdownToHtml(args.observation),
          remediation: markdownToHtml(args.remediation),
          references: args.references,
          cvssv3: args.cvssv3,
        }));
        return {
          content: [
            {
              type: "text",
              text: `Vulnerability updated successfully: ${JSON.stringify(updatedVulnerability, null, 2)}`,
            },
          ],
        };

      case "get_vulnerability_details":
        const vulnerabilityDetails = await pwndocRequest(`/vulnerabilities/details/${args.vulnerability_id}`);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(vulnerabilityDetails, null, 2),
            },
          ],
        };

      case "list_users":
        const users = await pwndocRequest("/users");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(users, null, 2),
            },
          ],
        };

      case "create_user":
        const newUser = await pwndocRequest("/users", "POST", buildBody({
          username: args.username,
          firstname: args.firstname,
          lastname: args.lastname,
          email: args.email,
          role: args.role,
          password: args.password,
        }));
        return {
          content: [
            {
              type: "text",
              text: `User created successfully: ${JSON.stringify(newUser, null, 2)}`,
            },
          ],
        };

      case "get_user":
        const user = await pwndocRequest(`/users/${args.user_id}`);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(user, null, 2),
            },
          ],
        };

      case "update_user":
        const updatedUser = await pwndocRequest(`/users/${args.user_id}`, "PUT", buildBody({
          username: args.username,
          firstname: args.firstname,
          lastname: args.lastname,
          email: args.email,
          role: args.role,
        }));
        return {
          content: [
            {
              type: "text",
              text: `User updated successfully: ${JSON.stringify(updatedUser, null, 2)}`,
            },
          ],
        };

      case "list_templates":
        const templates = await pwndocRequest("/templates");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(templates, null, 2),
            },
          ],
        };

      case "create_template":
        const formData = new FormData();
        formData.append("name", args.name);
        formData.append("description", args.description);
        const fileContent = fs.readFileSync(args.file);
        const fileName = path.basename(args.file);
        formData.append("file", fileContent, fileName);
        const newTemplate = await pwndocRequest("/templates", "POST", formData);
        return {
          content: [
            {
              type: "text",
              text: `Template created successfully: ${JSON.stringify(newTemplate, null, 2)}`,
            },
          ],
        };

      case "get_template":
        const template = await pwndocRequest(`/templates/${args.template_id}`);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(template, null, 2),
            },
          ],
        };

      case "update_template":
        const updatedTemplate = await pwndocRequest(`/templates/${args.template_id}`, "PUT", buildBody({
          name: args.name,
          description: args.description,
        }));
        return {
          content: [
            {
              type: "text",
              text: `Template updated successfully: ${JSON.stringify(updatedTemplate, null, 2)}`,
            },
          ],
        };

      case "update_audit":
        const updatedAudit = await pwndocRequest(`/audits/${args.audit_id}`, "PUT", buildBody({
          name: args.name,
          language: args.language,
          auditType: args.auditType,
        }));
        return {
          content: [
            {
              type: "text",
              text: `Audit updated successfully: ${JSON.stringify(updatedAudit, null, 2)}`,
            },
          ],
        };

      case "update_finding_in_audit":
        const updatedFinding = await pwndocRequest(
          `/audits/${args.audit_id}/findings/${args.finding_id}`,
          "PUT",
          buildBody({
            title: args.title,
            category: args.category,
            description: markdownToHtml(args.description),
            observation: markdownToHtml(args.observation),
            remediation: markdownToHtml(args.remediation),
            references: args.references,
            poc: markdownToHtml(args.poc),
            scope: markdownToHtml(args.scope),
            cvssv3: args.cvssv3,
            remediationComplexity: args.remediationComplexity,
            priority: args.priority,
          }),
        );
        return {
          content: [
            {
              type: "text",
              text: `Finding updated successfully: ${JSON.stringify(updatedFinding, null, 2)}`,
            },
          ],
        };

      case "delete_finding_from_audit":
        await pwndocRequest(
          `/audits/${args.audit_id}/findings/${args.finding_id}`,
          "DELETE"
        );
        return {
          content: [
            {
              type: "text",
              text: "Finding deleted successfully",
            },
          ],
        };

      case "add_collaborator_to_audit":
        const newCollaborator = await pwndocRequest(
          `/audits/${args.audit_id}/collaborators`,
          "POST",
          { user: args.user_id }
        );
        return {
          content: [
            {
              type: "text",
              text: `Collaborator added successfully: ${JSON.stringify(newCollaborator, null, 2)}`,
            },
          ],
        };

      case "add_reviewer_to_audit":
        const newReviewer = await pwndocRequest(
          `/audits/${args.audit_id}/reviewers`,
          "POST",
          { user: args.user_id }
        );
        return {
          content: [
            {
              type: "text",
              text: `Reviewer added successfully: ${JSON.stringify(newReviewer, null, 2)}`,
            },
          ],
        };

      case "import_audit":
        const importFormData = new FormData();
        const importFileContent = fs.readFileSync(args.file);
        const importFileName = path.basename(args.file);
        importFormData.append("file", importFileContent, importFileName);
        const importedAudit = await pwndocRequest("/audits/import", "POST", importFormData);
        return {
          content: [
            {
              type: "text",
              text: `Audit imported successfully: ${JSON.stringify(importedAudit, null, 2)}`,
            },
          ],
        };

      case "create_vulnerability_in_database":
        const newVulnerability = await pwndocRequest("/vulnerabilities", "POST", buildBody({
          title: args.title,
          category: args.category,
          description: markdownToHtml(args.description),
          observation: markdownToHtml(args.observation),
          remediation: markdownToHtml(args.remediation),
          references: args.references,
          cvssv3: args.cvssv3,
        }));
        return {
          content: [
            {
              type: "text",
              text: `Vulnerability created successfully: ${JSON.stringify(newVulnerability, null, 2)}`,
            },
          ],
        };

      case "upload_image":
        const imageFormData = new FormData();
        const imageFileContent = fs.readFileSync(args.file);
        const imageFileName = path.basename(args.file);
        imageFormData.append("file", imageFileContent, imageFileName);
        const uploadedImage = await pwndocRequest("/images", "POST", imageFormData);
        return {
          content: [
            {
              type: "text",
              text: `Image uploaded successfully: ${JSON.stringify(uploadedImage, null, 2)}`,
            },
          ],
        };

      case "get_settings":
        const settings = await pwndocRequest("/settings");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(settings, null, 2),
            },
          ],
        };

      case "update_settings":
        const updatedSettings = await pwndocRequest("/settings", "PUT", buildBody({
          reportTitle: args.reportTitle,
          reportLogo: args.reportLogo,
        }));
        return {
          content: [
            {
              type: "text",
              text: `Settings updated successfully: ${JSON.stringify(updatedSettings, null, 2)}`,
            },
          ],
        };

      case "get_my_profile":
        const myProfile = await pwndocRequest("/me");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(myProfile, null, 2),
            },
          ],
        };

      case "update_my_profile":
        const updatedProfile = await pwndocRequest("/me", "PUT", buildBody({
          username: args.username,
          firstname: args.firstname,
          lastname: args.lastname,
          email: args.email,
        }));
        return {
          content: [
            {
              type: "text",
              text: `Profile updated successfully: ${JSON.stringify(updatedProfile, null, 2)}`,
            },
          ],
        };

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return {
      content: [
        {
          type: "text",
          text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("pwndoc-ng MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});