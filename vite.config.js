import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The page runs on 5180 and sends every /api call on to the server on 3180.
export default defineConfig({
  plugins: [react()],
  server: { port: 5180, strictPort: true, proxy: { '/api': 'http://localhost:3180' } },
});
