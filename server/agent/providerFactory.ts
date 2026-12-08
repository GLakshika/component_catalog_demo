import { GeminiAgentProvider } from './GeminiAgentProvider.ts';
import { MockAgentProvider } from './MockAgentProvider.ts';
import type { AgentProvider } from './AgentProvider.ts';

export function createAgentProvider(): AgentProvider {
  const providerName = process.env.AGENT_PROVIDER ?? 'mock';
  if (providerName === 'mock') return new MockAgentProvider();
  if (providerName === 'gemini') return new GeminiAgentProvider();

  throw new Error(
    `Agent provider "${providerName}" is not available. Set AGENT_PROVIDER=mock or AGENT_PROVIDER=gemini.`,
  );
}
