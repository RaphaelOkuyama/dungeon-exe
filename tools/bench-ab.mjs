// Empacota o benchmark independente: node tools/bench-ab.mjs <saída.cjs>
// Congele uma referência antes de otimizar (ex.: tools/ref/pre-04.1.cjs) e compare com: node <ref.cjs> && node <novo.cjs>
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
const out = process.argv[2] ?? 'tools/ref/bench-current.cjs';
const esb = readdirSync('node_modules/.pnpm').find((d) => d.startsWith('esbuild@'));
execFileSync(
  process.execPath,
  [
    `node_modules/.pnpm/${esb}/node_modules/esbuild/bin/esbuild`,
    'apps/game/src/bench/standalone.ts',
    '--bundle',
    '--platform=node',
    '--format=cjs',
    `--outfile=${out}`,
    '--log-level=error',
    '--alias:@dungeon/engine=./packages/engine/src/index.ts',
    '--alias:@dungeon/scripting=./packages/scripting/src/index.ts',
  ],
  { stdio: 'inherit' },
);
console.log('gerado', out);
