/** Сборка сервера: TypeScript → ESM (server/*.mjs), без бандлинга node-модулей. */
import { build } from 'esbuild';
import { rmSync, mkdirSync } from 'node:fs';

rmSync('server-dist', { recursive: true, force: true });
mkdirSync('server-dist', { recursive: true });

const common = {
  bundle: false,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: false,
  logLevel: 'info',
};

await build({
  ...common,
  entryPoints: ['server/index.mjs', 'server/db.ts', 'server/auth.ts'],
  outdir: 'server-dist',
  outExtension: { '.js': '.mjs' },
});
