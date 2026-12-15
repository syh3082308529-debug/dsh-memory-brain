#!/usr/bin/env node
// 启动脑内星图可视化：node bin/brain-viz.mjs [--db 路径] [--port 8790]
import { spawn } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n, d) => (argv.indexOf(n) >= 0 ? argv[argv.indexOf(n) + 1] : d);
const db = resolve(arg('--db', join(homedir(), 'qqdp', '记忆', '记忆库.db')));
const port = arg('--port', '8790');
const server = join(here, '..', 'viz', 'server.mjs');
console.log(`[brain-viz] db=${db} port=${port}`);
const child = spawn(process.execPath, [server, '--db', db, '--port', String(port)], { stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
