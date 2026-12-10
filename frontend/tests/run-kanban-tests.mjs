import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const output=fileURLToPath(new URL('../out-tsc/node-tests/kanban.test.mjs',import.meta.url));
await build({absWorkingDir:root,entryPoints:['tests/kanban.test.ts'],outfile:output,bundle:true,packages:'external',platform:'node',format:'esm',tsconfig:'tsconfig.json'});
const result=spawnSync(process.execPath,['--import','@angular/compiler','--test',output],{cwd:root,stdio:'inherit'});
process.exitCode=result.status??1;
