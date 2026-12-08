# Integration Component Catalog

A React + TypeScript conversational preview for configuring a GitHub Issues → Google Sheets integration. The chat selects and renders reusable forms from the component registry as details are requested. All data is sample-only.

## Run locally

```bash
npm install
```

Start the Agent API and Vite frontend in separate terminals:

```bash
npm run dev:agent
npm run dev
```

The frontend proxies `/api` requests to the local Node server on `127.0.0.1:3100`. If that port is occupied, set the same `AGENT_API_PORT` for both commands (for example, `AGENT_API_PORT=3101 npm run dev:agent` and `AGENT_API_PORT=3101 npm run dev`). The API uses Node's built-in HTTP module and TypeScript type stripping; use Node 22.6 or newer. Create a production build with `npm run build`, which type-checks both the frontend and API.

## Agent and component architecture

- `src/components/chat/` renders the conversation and collects natural-language input.
- `src/services/agentApiClient.ts` sends typed conversation requests to the local API and reports HTTP or response-format errors.
- `server/agent/AgentProvider.ts` defines the backend provider contract. `server/agent/MockAgentProvider.ts` delegates to the existing rules-based planner and returns conversation state, workflow progress, missing information, and clarification details.
- `src/services/mockAgentService.ts` remains the explicitly rule-based mock planner. It extracts repository, issue-filter, and Sheets destination details into `IntegrationContext`, incorporates validated form submissions, and derives workflow progress from requested components, dependencies, and configuration validity. It does not call an LLM.
- `server/httpServer.ts` validates bounded JSON requests for `POST /api/agent` and reports the selected runtime provider through `GET /api/agent/status`; `server/agent/providerFactory.ts` selects the mock provider by default. Agent responses identify whether Gemini or the mock fallback handled the request.
- `src/services/integrationContext.ts` contains the shared context/configuration synchronization helpers used by the UI and planner.
- `src/components/catalog/DynamicComponentRenderer.tsx` resolves agent component IDs through the registry, normalizes conversation configuration into form initial values, and renders only approved TSX components.
- `src/registry/componentMetadata.ts` contains React-free component metadata and dependencies for backend planning. `src/registry/componentRegistry.ts` combines that metadata with the approved React references for rendering.
- `src/components/workflow/WorkflowProgress.tsx` shows completed, active, pending, and needs-review configuration steps.
- `src/components/workflow/WorkflowReview.tsx` summarizes the saved GitHub, Sheets, and field-mapping configuration, routes Edit actions back through existing forms, and enables confirmation only when every required step is valid.
- `src/components/workflow/WorkflowExecution.tsx` runs a local simulation using mock issues, saved filters, and saved field mappings; it shows stage status and a Sheets row preview without contacting external services.
- `src/services/workflowSimulation.ts` validates execution prerequisites, applies repository/state/label/assignee/limit filters, preserves source values while transforming rows, and returns a structured result saved in `IntegrationContext`.
- `src/components/github/` and `src/components/google-sheets/` contain forms that return validated values through the shared submission contract.
- Google Sheets Connection can be configured independently of GitHub. Sheets Destination requires that connection and reuses its spreadsheet and sheet selections as editable prefills; Sheets Field Mapping follows the destination step, validates unique source fields and destination columns, and stores the structured mappings in conversation state for later editing. GitHub prerequisites are included only when the requested workflow needs them.
- `IntegrationContext` in `src/types/AgentTypes.ts` is the single client-side source of truth for chat-extracted and submitted values. The `IntegrationConfigurationState` sent to the agent is derived from it.
- Component messages track pending, active, completed, and needs-update lifecycle states so active forms are reused instead of duplicated.
- Completed forms can be reopened from their message; valid edits update the same context and component entry.
- The conversation remains open after workflow completion. Follow-up configuration edits go through the active provider and reopen the saved component; simulation runs only after the user submits the execution form.
- Updating a connection marks configured dependents for review using the registry dependency metadata. Changing the selected spreadsheet or worksheet also marks its field mappings for review.

The backend supports `AGENT_PROVIDER=mock` (the default) and `AGENT_PROVIDER=gemini`. To use Gemini locally, copy `.env.example` to `.env`, set `GEMINI_API_KEY`, and run `npm run dev:agent`; the server script loads `.env` before provider initialization. `GEMINI_MODEL` may select another supported model. `.env` is ignored by Git. Gemini returns a schema-constrained decision that is validated against the component catalog and field rules. Proposed values only prefill an existing form; they do not update workflow state until the user submits it. If the Gemini request fails or produces invalid output, the provider explicitly falls back to the mock agent. The frontend never evaluates generated JSX.

Run `npm run test:agent` for provider, validation, fallback, token-redaction, and workflow-state tests. To test a live Gemini request, configure a valid key in `.env`, start the agent server with `npm run dev:agent`, and submit a chat request in the UI. Never share or commit the key.

The workflow is marked ready for simulation only after all required steps pass validation and the user confirms the review. The final execution step uses mock data and does not execute the integration or move data.

## Mock-only safety

There are no GitHub or Google Sheets API calls, OAuth flows, or real workflow execution. The final workflow step only simulates retrieval and prepares a local row preview; nothing is transferred. The GitHub token remains in frontend memory and is never included in the Agent API request; the API receives only whether a mock token was configured. No provider API keys are loaded or sent to the frontend. Use sample credentials only.
