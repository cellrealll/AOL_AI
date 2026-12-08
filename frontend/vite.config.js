import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The AIR backend (FastAPI) runs on port 8000 by default; override with AIR_API_TARGET.
const apiTarget = process.env.AIR_API_TARGET || 'http://127.0.0.1:8000';
const proxy = { '/api': {
  target: apiTarget,
  changeOrigin: true,
  configure(server) {
    server.on('error', (_error, _request, response) => {
      if (!response || response.headersSent || typeof response.writeHead !== 'function') return;
      response.writeHead(503, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ detail: 'The AIR forecast service is offline. Start the AIR server, then try again.' }));
    });
  }
} };

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy }
});
