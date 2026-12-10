import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
await build({entryPoints:['tests/project-overview.test.ts'],outfile:'out-tsc/node-tests/project-overview.test.mjs',bundle:true,packages:'external',platform:'node',format:'esm',tsconfig:'tsconfig.json'});
const result=spawnSync(process.execPath,['--import','@angular/compiler','--test','out-tsc/node-tests/project-overview.test.mjs'],{stdio:'inherit'});
process.exitCode=result.status??1;
