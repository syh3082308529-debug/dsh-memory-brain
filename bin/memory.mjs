#!/usr/bin/env node
// 脑内星图命令行：不装 DSH 也能先玩一玩。
import { Brain } from '../lib/brain.js';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyFileSync, existsSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const defaultDb = join(homedir(), 'qqdp', '记忆', '记忆库.db');
const seedDb = join(here, '..', 'seed', 'brain.db');
const args = process.argv.slice(2);
const cmd = args[0] || 'help';
const flags = {};
for (let i = 1; i < args.length; i += 1) {
  const a = args[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    const v = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : 'true';
    flags[k] = v;
  } else if (!flags._) {
    flags._ = a;
  }
}
const dbPath = resolve(flags.db || defaultDb);
const brain = () => new Brain(dbPath);

function print(t) { console.log(t); }

if (cmd === 'init') {
  if (existsSync(dbPath) && flags.force !== 'true') {
    print(`已经存在：${dbPath}（要覆盖加 --force）`);
    process.exit(1);
  }
  for (const p of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) rmSync(p, { force: true });
  copyFileSync(seedDb, dbPath);
  print(`已初始化：${dbPath}`);
} else if (cmd === 'remember') {
  const kind = flags.kind || 'fact';
  const text = flags.text || flags._;
  if (!text) { print('用法: memory remember --kind fact --text "内容"'); process.exit(1); }
  const b = brain();
  const id = b.write(kind, String(text), flags.peer || 'self', flags['peer-name']);
  print(`已写入 ${id}`);
  b.close();
} else if (cmd === 'recall') {
  const q = flags.query || flags._;
  if (!q) { print('用法: memory recall "关键词"'); process.exit(1); }
  const b = brain();
  const hits = b.search(String(q), { limit: Number(flags.limit || 6), type: flags.type });
  if (!hits.length) print('没查到');
  for (const h of hits) print(`${h.id} [${h.type}] ${h.name}\n  score=${h.score} 命中=${h.matched.join('、')}\n  ${h.summary}${h.path ? `\n  路径：${h.path}` : ''}`);
  b.close();
} else if (cmd === 'state') {
  const b = brain();
  b.saveState({
    当前任务: flags.current || '',
    进度: flags.progress || '',
    下一步: flags.next || '',
    阻塞: flags.blockers || '',
    未兑现承诺: flags.promises || '',
  });
  print('状态槽已更新');
  b.close();
} else if (cmd === 'stats') {
  const b = brain();
  print(JSON.stringify(b.stats(), null, 1));
  b.close();
} else if (cmd === 'export') {
  const b = brain();
  print(JSON.stringify(b.graph(Number(flags.limit || 50)), null, 1));
  b.close();
} else {
  print(`用法：
  memory init [--db 路径] [--force]
  memory remember --kind fact|rule|promise|person|diary --text "内容" [--peer id]
  memory recall "关键词" [--limit 6] [--type rule]
  memory state --current "..." --progress "..." --next "..." --blockers "..." --promises "..."
  memory stats
  memory export [--limit 50]

默认库：${defaultDb}`);
}
