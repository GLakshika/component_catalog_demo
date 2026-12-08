import type {
  AgentApiResponse,
  AgentProviderName,
  AgentRequest,
} from '../../src/types/AgentTypes.ts';

export interface AgentProvider {
  readonly providerName: AgentProviderName;
  respond(request: AgentRequest): Promise<AgentApiResponse>;
}
