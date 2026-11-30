import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// API_PORT lets a test run point the client at another server; the default is the normal one
const api = `http://localhost:${process.env.API_PORT || 3001}`;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': api,
      '/uploads': api,
    },
  },
});
