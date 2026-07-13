import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Single-origin dev: the browser only talks to :5173; /api and /auth are
// proxied to the Express server on :3000 so cookies + OAuth "just work".
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/auth': 'http://localhost:3000',
    },
  },
});
