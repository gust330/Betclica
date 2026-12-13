import { build, context } from 'esbuild';
const options = {
  entryPoints: ['public/app.js', 'frontend/theme.css', 'frontend/guide.jsx'],
  bundle: true,
  splitting: true,
  jsx: 'automatic',
  format: 'esm',
  target: 'es2022',
  entryNames: '[name]',
  outdir: 'public/build',
  assetNames: '[name]-[hash]',
  loader: { '.woff2': 'file' },
  external: ['/assets/*', './public/*.js'],
  minify: true,
  logLevel: 'info',
};
if (process.argv.includes('--watch')) {
  const builder = await context(options);
  await builder.watch();
} else await build(options);
