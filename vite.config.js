import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/Cube/',
  plugins: [
    react(),
    {
      name: 'material-expressive-stylesheets',
      enforce: 'pre',
      transform(code, id) {
        if (!id.includes('/@material/web/labs/gb/') || !id.split('?', 1)[0].endsWith('.js')) return null;
        // Google ships the same stylesheet as a Lit module alongside each CSS
        // module import. Use that entry in both Vite builds and the dev server.
        const imports = /^(import\s+\w+\s+from\s+)(['"])([^'"]+\.css)\2\s+with\s*\{\s*type:\s*['"]css['"]\s*\}/gm;
        const bundled = code.replace(imports, '$1$2$3result.js$2');
        return bundled === code ? null : bundled;
      },
    },
  ],
  optimizeDeps: {
    include: ['cubejs'],
    exclude: ['@material/web'],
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
