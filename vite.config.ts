import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // The API port as the API reads it: the shell first, then .env (prefix '' loads every key).
  const port = process.env.PORT ?? loadEnv(mode, process.cwd(), '').PORT ?? '3000';
  return {
    // The router plugin must run before the React plugin. Code splitting is explicit: only
    // `*.lazy.tsx` routes (the desk, the part page) and `lazy()` imports (the filter sheet, the
    // reset dialog) load on demand.
    plugins: [tanstackRouter({ target: 'react' }), react(), tailwindcss()],
    // .size-limit.js reads which chunks each page loads from it. Vercel's build leaves it out.
    build: { manifest: true },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    // `pnpm dev` runs the local API next to Vite (server/local.ts).
    server: {
      host: '127.0.0.1',
      proxy: { '/api': `http://127.0.0.1:${port}` },
    },
  };
});
