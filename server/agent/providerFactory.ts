import { MockAgentProvider } from './MockAgentProvider.ts';
import type { AgentProvider } from './AgentProvider.ts';

export function createAgentProvider(): AgentProvider {
  const providerName = process.env.AGENT_PROVIDER ?? 'mock';
  if (providerName === 'mock') return new MockAgentProvider();

  throw new Error(
    `Agent provider "${providerName}" is not available. Set AGENT_PROVIDER=mock until a provider adapter is configured.`,
  );
}
