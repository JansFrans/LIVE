import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    host: true,
    // Let TikTok LIVE Studio load the local app through a loopback hostname alias.
    allowedHosts: ['localtest.me'],
  },
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
});
