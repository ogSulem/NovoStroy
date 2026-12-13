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

// Расчёт собираем одним бандлом: calc.ts тянет geometry/engineering/types,
// а без бандла относительные импорты без расширений в ESM не разрешаются.
// Бандл немного дублирует расчёт, зато сервер и интерфейс считают одним кодом.
await build({
  ...common,
  bundle: true,
  entryPoints: ['src/lib/calc.ts'],
  outfile: 'server-dist/lib/calc.mjs',
  packages: 'external',
});
