// 回归测试总入口：跑 tests/ 下所有 *.test.mjs，每个文件一个独立进程，互不影响。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('./tests/', import.meta.url));
const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.mjs')).map(f => dir + f);
const { status, error } = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
if (error) throw error;
process.exitCode = status ?? 1;
