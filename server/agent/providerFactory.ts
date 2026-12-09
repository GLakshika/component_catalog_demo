import { MockAgentProvider } from './MockAgentProvider.ts';
import type { AgentProvider } from './AgentProvider.ts';

export function createAgentProvider(): AgentProvider {
  return new MockAgentProvider();
}
