# Connect an AI agent to Pinway

Pinway includes an optional MCP server for working with the project open in the app. Agents can create/open projects, edit Code, build circuits, design LVGL screens and Web dashboards, generate source files, compile and save/export `.pw` projects.

1. Install Node.js 22 or newer on the same computer.
2. Open **Settings → AI & MCP** and enable **Allow AI agents**.
3. Choose **Codex** or **Claude Desktop** in **AI agent**. Follow the built-in steps and copy the matching configuration: TOML for Codex, JSON for Claude Desktop.
4. Keep Pinway open. Start the agent with “Read the Pinway guide, inspect the project, then …”.

The connection uses MCP over stdio. A bundled Node.js entry point connects to Pinway over an authenticated loopback bridge. No network interface is exposed beyond `127.0.0.1`. Each app session receives a fresh token stored in a private connection file; client configuration contains the file path rather than the token. Copy the configuration again if you move the application.

Turning access off disconnects clients and cancels queued requests. An operation already executing may finish; read the project state before retrying after cancellation or timeout. Do not enable this for an agent you do not trust with the project's source code, embedded images or network credentials.

## Codex / desktop MCP settings

Choose **Codex** in Pinway’s **AI agent** selector. Open **Settings → MCP servers → Add server** in Codex and choose **STDIO**. Name the server `pinway` and use the `command`, `args` and `env` shown by Pinway.

Alternatively, copy Pinway’s Codex TOML block into `~/.codex/config.toml`, keeping your existing settings. Save and restart the client connection. See the [official MCP setup guide](https://learn.chatgpt.com/docs/extend/mcp).

## Claude Desktop

Choose **Claude Desktop** in Pinway’s **AI agent** selector. In Claude Desktop open **Settings → Developer → Edit Config**. Copy the JSON from Pinway into `claude_desktop_config.json`. If the file already contains other MCP servers, merge only `mcpServers.pinway` into its existing `mcpServers` object.

The configuration file is located at:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux: `~/.config/Claude/claude_desktop_config.json`

Save, completely quit Claude Desktop and reopen it. Keep Pinway open with AI access enabled. See the [official local MCP connection guide](https://modelcontextprotocol.io/docs/2026-07-28/develop/connect-local-servers).

## Available tools

| Tool | Purpose |
| --- | --- |
| `pinway_guide` | Editing workflow, model examples and capabilities |
| `pinway_project` | State, create/open, board selection, workspace selection, save/export, compile |
| `pinway_files` | Live Code file listing, reading, writing, renaming and moving to Trash |
| `pinway_build` | Component catalog and validated circuit editing |
| `pinway_display` | Live LV Studio document editing and LVGL C generation |
| `pinway_web` | Web layout editing, block templates and firmware integration |

File writes and layout replacement require a `base` token from the latest read. Switching projects refuses to discard unsaved changes. Workspace edits affect the live editors, including unsaved work, rather than silently replacing stale files on disk. Build and Web replacement creates an undo step; Display replacement loads a complete LV Studio document. Save the whole project to persist the work across all tools.

Generation preserves the existing protections for manually edited generated files. For Web manual-file changes, generation returns diffs and a review token. After reviewing them, the agent must explicitly list the accepted files and return that token; changed inputs invalidate the review. The same review is also available in the app. LVGL generation creates the UI source; a board-specific display/touch port and the required LVGL libraries must still be configured. Web firmware supports the ESP32/ESP8266 boards supported by Pinway Web. Compilation requires the selected board core and libraries to be installed. The compile action returns a job immediately; poll `pinway_project` state and inspect `compile.state` and `compile.result` until it finishes. MCP does not flash boards or execute shell commands.
