import type { AgentApiResponse, AgentRequest } from '../../src/types/AgentTypes.ts';

export interface AgentProvider {
  respond(request: AgentRequest): Promise<AgentApiResponse>;
}
