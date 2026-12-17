import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    emptyOutDir: false,
  },
  server: {
    proxy: {
      '/api/v1/team-modules': {
        target: 'http://127.0.0.1:1052',
        changeOrigin: true,
      },
      '/api': {
        target: 'http://127.0.0.1:1052',
        changeOrigin: true,
      },
    },
  },
});
