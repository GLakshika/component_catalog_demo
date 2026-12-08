import { createAgentProvider } from './agent/providerFactory.ts';
import { createAgentHttpServer } from './httpServer.ts';

const port = Number(process.env.AGENT_API_PORT ?? '3100');
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('AGENT_API_PORT must be a whole number between 1 and 65535.');
}

const server = createAgentHttpServer(createAgentProvider());
server.listen(port, '127.0.0.1', () => {
  console.info(`Mock Agent API listening on http://127.0.0.1:${port}`);
});
server.on('error', (error) => {
  console.error('Could not start the Agent API:', error);
  process.exitCode = 1;
});
