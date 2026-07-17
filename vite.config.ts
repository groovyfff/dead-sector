import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  resolve: {
    // Dead Sector uses Arcade Physics only. The smaller official Phaser build
    // keeps rendering, audio, particles, cameras and every game object we use.
    alias: { phaser: 'phaser/dist/phaser-arcade-physics.min.js' },
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
  },
  esbuild: {
    drop: ['debugger'],
  },
  server: {
    port: 5173,
  },
});
