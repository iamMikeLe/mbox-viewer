import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron/simple'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    electron({
      main: {
        entry: 'electron/main.ts',
        vite: {
          build: {
            rollupOptions: {
              // mailparser is CJS with dynamic requires — keep it external and
              // resolve it from node_modules at runtime instead of bundling.
              external: ['mailparser'],
              output: { format: 'es' },
            },
          },
          publicDir: false,
        },
      },
      preload: {
        input: 'electron/preload.ts',
      },
    }),
  ],
})
