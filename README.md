# Integration Component Catalog

A React + TypeScript conversational preview for configuring a GitHub Issues → Google Sheets integration. The chat selects and renders reusable forms from the component registry as details are requested. All data is sample-only.

## Run locally

```bash
npm install
npm run dev
```

Create a production build with `npm run build`.

## Agent and component architecture

- `src/components/chat/` renders the conversation and collects natural-language input.
- `src/services/mockAgentService.ts` is an explicitly rule-based local planner. It extracts repository, issue-filter, and Sheets destination details into `IntegrationContext`, incorporates validated form submissions, and uses prerequisites plus current configuration to choose the next missing component. It does not call an LLM.
- `src/components/catalog/DynamicComponentRenderer.tsx` resolves agent component IDs through the registry, normalizes conversation configuration into form initial values, and renders only approved TSX components.
- `src/registry/componentRegistry.ts` maps stable IDs to extensible metadata (including required and optional fields) and React references.
- `src/components/github/` and `src/components/google-sheets/` contain forms that return validated values through the shared submission contract.
- `IntegrationContext` in `src/types/AgentTypes.ts` is the single client-side source of truth for chat-extracted and submitted values. The `IntegrationConfigurationState` sent to the agent is derived from it.
- Component messages track requested, active, completed, and needs-update lifecycle states so active forms are reused instead of duplicated.
- Completed forms can be reopened from their message; valid edits update the same context and component entry.

An LLM is not configured in this project. The mock service is isolated behind a typed request/response boundary so a backend or LLM adapter can replace it later without changing the chat renderer. The frontend never evaluates generated JSX. Completion is reported only after every required field for the components requested in the conversation passes validation.

## Mock-only safety

There are no GitHub or Google Sheets API calls, OAuth flows, or workflow execution. The GitHub token remains in in-memory form state for the local preview and is not displayed in chat or sent to a service. Use sample credentials only.
