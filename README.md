# pwndoc-mcp-server

**A Model-Context-Protocol (MCP) server for interacting with `pwndoc-ng` and `pwndoc` instances.**

This project provides a wrapper around the `pwndoc-ng` and `pwndoc` APIs, exposing their functionalities as a set of tools that can be used by any MCP-compatible client. This allows for programmatic control over audits, vulnerabilities, reports, and more.

This project is not officially affiliated with the `pwndoc-ng` or `pwndoc` projects. It is a community-driven effort to enable programmatic interaction with `pwndoc-ng` and `pwndoc`.

## About pwndoc-ng and pwndoc

[pwndoc-ng](https://github.com/pwndoc-ng/pwndoc-ng) is a web-based application designed to streamline the reporting process for penetration testers. It acts as a collaborative vulnerability database and a pentest reporting tool, aiming to reduce the time spent on documentation and increase efficiency in penetration testing workflows.

The original [pwndoc](https://github.com/pwndoc/pwndoc) is the predecessor to `pwndoc-ng`. While `pwndoc-ng` is a complete rewrite, the API remains largely compatible. This MCP server should work with both versions.

## Features

*   **MCP Server:** Exposes `pwndoc-ng` API as a set of tools for MCP clients.
*   **Programmatic Control:** Automate your `pwndoc-ng` workflows.
*   **Dockerized:** Easy to deploy and run as a Docker container.
*   **Comprehensive Toolset:** Covers a wide range of `pwndoc-ng` functionalities.

## Getting Started

### Prerequisites

*   Docker
*   A running instance of `pwndoc-ng`

### Build the Docker Image

```bash
docker build -t pwndoc-mcp .
```

### Run the Server

1.  **Set Environment Variables:**

    *   `PWNDOC_USER`: A `pwndoc-ng` username with admin rights.
    *   `PWNDOC_PASS`: Your `pwndoc-ng` password.
    *   `PWNDOC_URL`: The URL of your `pwndoc-ng` instance (e.g., `https://localhost:8443`).

2.  **Run the wrapper script:**

    ```bash
    ./pwndoc-mcp-wrapper.sh
    ```

3.  **Authenticate:**

    Once the server is running, you need to call the `login` tool to authenticate and store the session token in memory for the current session. After that, you can use the other tools.

## Local Development

For local development, you can run the server without Docker using `tsx`.

1.  **Install Dependencies:**

    ```bash
    npm install
    ```

2.  **Set Environment Variables:**

    *   `PWNDOC_URL`: The URL of your `pwndoc-ng` instance.
    *   `PWNDOC_USER`: Your `pwndoc-ng` username with admin rights.
    *   `PWNDOC_PASS`: Your `pwndoc-ng` password.

3.  **Run the development server:**

    ```bash
    npm run dev
    ```

4.  **Authenticate:** Call the `login` tool to authenticate before using other tools.

> **Note:** The `create_template`, `import_audit`, and `upload_image` tools read files from the local filesystem. When running via Docker, you must mount a volume to make files accessible to the container.

## Available Tools

The following tools are available, grouped by category:

**Audits**
* `list_audits`
* `get_audit`
* `create_audit`
* `update_audit`
* `add_vulnerability_to_audit`
* `update_finding_in_audit`
* `delete_finding_from_audit`
* `add_collaborator_to_audit`
* `add_reviewer_to_audit`
* `generate_report`
* `import_audit`

**Clients**
* `list_clients`
* `create_client`
* `get_client`
* `update_client`

**Companies**
* `list_companies`
* `create_company`
* `get_company`
* `update_company`

**Data**
* `list_roles`
* `list_languages`
* `list_vulnerability_categories`
* `list_vulnerability_types`
* `list_sections`
* `list_remediation_complexities`
* `list_cvss_v3_1_vectors`
* `list_custom_fields`

**Vulnerabilities**
* `list_vulnerabilities`
* `get_vulnerability`
* `update_vulnerability`
* `get_vulnerability_details`
* `create_vulnerability_in_database`

**Users**
* `list_users`
* `create_user`
* `get_user`
* `update_user`

**Templates**
* `list_templates`
* `create_template`
* `get_template`
* `update_template`

**Images**
* `upload_image`

**Settings**
* `get_settings`
* `update_settings`

**Me**
* `get_my_profile`
* `update_my_profile`

## Disclaimer

This project is not an official `pwndoc` and/or `pwndoc-ng` project. It is a community-driven effort and is not supported by the `pwndoc` and/or `pwndoc-ng` developers.

## License

This project is licensed under the [MIT License](LICENSE).

# Support

If you would like to help me and sponsor this project, or just show your love, you can [:coffee: Buy me a coffee](https://buymeacoffee.com/dmsk)

