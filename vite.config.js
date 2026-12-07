import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  base: '/Cube/',
  plugins: [react(), tailwind()],
  optimizeDeps: {
    include: ['cubejs'],
    rolldownOptions: {
      plugins: [{
        name: 'cubejs-commonjs-solver',
        transform(code, id) {
          if (!id.endsWith('/cubejs/lib/solve.js')) return null;
          // Dev dependencies run as ES modules. Select cubejs's own CommonJS
          // branch without accessing the legacy script-global `this.Cube`.
          return code.replace("this.Cube || require('./cube')", "require('./cube')");
        },
      }],
    },
  },
  build: { target: 'es2022' },
});
