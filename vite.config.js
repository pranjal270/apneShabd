import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
  // Only used by `npm run dev:web`. Production serves the built files from Express.
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
