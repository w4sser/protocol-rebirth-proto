import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The dev UI is bound to localhost only. API calls are proxied to the local server
// (server/index.ts), which also binds to 127.0.0.1 by default.
const apiPort = Number(process.env.INSIGHTS_API_PORT || 5175);

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: Number(process.env.INSIGHTS_UI_PORT || 5174),
    strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${apiPort}` },
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 900, sourcemap: false },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
} as any);
