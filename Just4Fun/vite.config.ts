import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
      '@games': resolve(__dirname, 'src/games'),
      '@hub': resolve(__dirname, 'src/hub'),
    },
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        'neon-drift': resolve(__dirname, 'games/neon-drift.html'),
        'stack-tower': resolve(__dirname, 'games/stack-tower.html'),
        'dune-buggy': resolve(__dirname, 'games/dune-buggy.html'),
        'brick-breaker': resolve(__dirname, 'games/brick-breaker.html'),
        'memory-grid': resolve(__dirname, 'games/memory-grid.html'),
        'car-escape': resolve(__dirname, 'games/car-escape.html'),
      },
      output: {
        manualChunks: {
          three: ['three'],
          'cannon-es': ['cannon-es'],
        },
      },
    },
  },
  optimizeDeps: {
    include: ['three', 'cannon-es'],
    exclude: [],
  },
})
