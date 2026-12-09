# Integration Component Catalog

A React + TypeScript conversational prototype for configuring a GitHub Issues → Google Sheets integration. It uses reusable TSX components selected by a local rules-based mock agent. All data is sample-only.

## Features

- Conversational component selection based on user requests.
- Dynamic rendering of approved components from a component registry.
- Five configuration forms with validation and editable saved values.
- Shared integration context for configuration and workflow state.
- Dependency-aware workflow progress and configuration review.
- Mock workflow execution with issue filtering, field mapping, and a Google Sheets row preview.
- Previous execution previews are invalidated when relevant configurations change.

## Tech Stack

- React, TypeScript, Vite
- Node.js HTTP server
- Rules-based mock agent
- CSS

## Run Locally

**Requirements:** Node.js 22.6 or newer.

Install dependencies:

```bash
npm install
```

Start the Agent API and frontend in separate terminals:

```bash
npm run dev:agent
npm run dev
```

The frontend proxies `/api` requests to the local server at `127.0.0.1:3100`.

If the port is occupied, use the same `AGENT_API_PORT` for both commands:

```bash
AGENT_API_PORT=3101 npm run dev:agent
AGENT_API_PORT=3101 npm run dev
```

## Architecture

| Location | Responsibility |
|---|---|
| `src/components/chat/` | Chat interface and user input |
| `server/agent/` | Agent provider contract, mock provider, and provider selection |
| `server/httpServer.ts` | Local Agent API |
| `src/services/mockAgentService.ts` | Rules-based intent recognition and workflow planning |
| `src/registry/` | Component metadata, dependencies, and registry |
| `src/components/catalog/` | Dynamic component rendering |
| `src/components/github/` | GitHub configuration forms |
| `src/components/google-sheets/` | Google Sheets configuration forms |
| `src/components/workflow/` | Workflow progress, review, and execution UI |
| `src/services/integrationContext.ts` | Shared configuration and context management |
| `src/services/workflowSimulation.ts` | Mock issue filtering and row generation |
| `src/services/workflowExecutionState.ts` | Execution preview invalidation |
| `src/types/AgentTypes.ts` | Shared TypeScript types |

The component registry defines approved UI components and their dependencies. The mock agent uses component metadata and conversation context to determine the next required configuration step.

Submitted values are stored in a shared integration context. Users can reopen completed forms and edit configurations. Changes to a connection trigger revalidation of dependent steps.

## Testing and Build

Run automated tests:

```bash
npm run test:agent
```

The tests cover component selection, configuration validation, state persistence, workflow dependencies, and execution-state handling.

Create a production build and run TypeScript checks:

```bash
npm run build
```

## Mock Execution and Limitations

The prototype uses a rules-based mock agent and sample GitHub issues. It does not use an LLM or make real GitHub or Google Sheets API calls.

Workflow execution only simulates issue retrieval, filtering, field mapping, and row generation. No data is transferred.

The GitHub token remains in frontend memory and is not included in Agent API requests. Use sample credentials only.
