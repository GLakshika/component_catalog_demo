import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const agentApiPort = process.env.AGENT_API_PORT ?? '3100';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': `http://127.0.0.1:${agentApiPort}`,
    },
  },
});
