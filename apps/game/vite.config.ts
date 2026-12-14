import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  worker: { format: 'es' },
  server: { port: 5173, strictPort: true },
  build: {
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      output: {
        // O cenário e o editor são carregados em paralelo ao escolher uma campanha.
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (id.includes('/node_modules/phaser/')) return 'phaser';
          if (
            id.includes('/monaco-editor/esm/vs/') &&
            !id.includes('/basic-languages/') &&
            !id.includes('/vs/language/')
          )
            return 'editor';
        },
      },
    },
  },
});
