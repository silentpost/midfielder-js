import { defineConfig } from 'tsup';

// For bundlers: `midfielder`, `midfielder/react` and `midfielder/vue`.
const modules = {
  entry: { index: 'src/index.ts', react: 'src/react.tsx', vue: 'src/vue.ts' },
  target: 'es2020',
  external: ['react', 'vue'],
};

export default defineConfig([
  { ...modules, format: 'esm', splitting: true, dts: true },
  { ...modules, format: 'cjs', splitting: false, dts: true },
  // For a script tag: enhances the page by itself, `window.Midfielder`.
  {
    entry: { midfielder: 'src/auto.ts' },
    format: 'iife',
    globalName: 'Midfielder',
    target: 'es2020',
    minify: true,
    outExtension: () => ({ js: '.min.js' }),
  },
]);
