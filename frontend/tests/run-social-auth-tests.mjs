import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
await build({ entryPoints: ['tests/social-auth.test.ts', 'tests/avatar-auth.test.ts'], outdir: 'out-tsc/social-auth-tests', outExtension: { '.js': '.mjs' }, bundle: true, packages: 'external', platform: 'node', format: 'esm', tsconfig: 'tsconfig.json' });
const result = spawnSync(process.execPath, ['--import', '@angular/compiler', '--test', 'out-tsc/social-auth-tests/social-auth.test.mjs', 'out-tsc/social-auth-tests/avatar-auth.test.mjs'], { stdio: 'inherit' });
process.exitCode = result.status ?? 1;
