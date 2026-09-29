---
name: cap-cli
description: "Use when running CAP/codeapp-js-cli Power Platform commands from a VS Code terminal for authentication, environments, Dataverse, tables, environment variables, flows, connectors, import, setup, mockups, or deploy."
---

# CAP CLI in the Integrated Terminal

The CodeAppJS extension puts `CAP` on the `PATH` of **new local VS Code terminals**. Use a terminal in the target project folder; run `CAP --help` to discover the supported commands and `CAP deploy --help` for the package's deployment options. The extension does not bundle the optional Copilot SDK, so CAP chat, `CAP-p`, `copilot`, `model`, `session`, `edit`, `skills`, and `instruction` are unavailable. Use VS Code's agent and skills for those tasks.

| Command | Use |
| --- | --- |
| `CAP auth` (`--change`, `--logout`) | Sign in, switch accounts, or sign out. |
| `CAP environment` (`--info`, `--<url>`) | Select or inspect a Power Platform environment. |
| `CAP dataverse --<table-name>` | Add a Dataverse table schema. |
| `CAP table` | Create a Dataverse table and columns. |
| `CAP environment-variable` (`envvar`, `environmentvariable`) | Create a JSON environment variable. |
| `CAP flow` (`--<flow-id>`) | Select a flow or add its schema by ID. |
| `CAP connector --<api-name>` | Add a connector file. |
| `CAP import` | Import a code app solution. |
| `CAP setup` | Add starter files to the project. |
| `CAP mockup` (`--<number>`) | Open a mockup from `agent/`. |
| `CAP deploy` (`--debugger`) | Deploy the code app. |

Run from the intended workspace folder because setup, import, schema generation, and deploy read or write files relative to the current project. Some commands prompt in the terminal or open a browser for sign-in; use an interactive terminal for those, or pass explicit flags when the CLI supports non-interactive execution. Do not put tokens or passwords in commands, logs, or chat. Confirm the target environment before creating resources or deploying; check command output and exit status before reporting success. If `CAP` is not found, open a fresh local VS Code terminal after the extension activates.