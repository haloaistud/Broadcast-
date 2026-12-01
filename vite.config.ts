import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'react';
          }
          if (id.includes('/node_modules/socket.io-client/') || id.includes('/node_modules/engine.io-client/')) {
            return 'realtime';
          }
          if (
            id.includes('/node_modules/motion/') ||
            id.includes('/node_modules/framer-motion/') ||
            id.includes('/node_modules/lucide-react/')
          ) {
            return 'ui';
          }
          return 'vendor';
        },
      },
    },
  },
});
