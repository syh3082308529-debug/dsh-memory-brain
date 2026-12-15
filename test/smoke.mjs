// 冒烟测试：seed 能打开、能检索、能写、能注入
import { copyFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Brain } from '../lib/brain.js';

const here = dirname(fileURLToPath(import.meta.url));
const tmp = join(here, '.tmp-brain.db');
for (const p of [tmp, `${tmp}-wal`, `${tmp}-shm`]) rmSync(p, { force: true });
copyFileSync(join(here, '..', 'seed', 'brain.db'), tmp);

const b = new Brain(tmp);
const before = b.stats();
console.log('seed stats', before);
if (before.nodes < 10) throw new Error('seed 节点太少');

const hits = b.search('打扰');
console.log('search 打扰 ->', hits.map((h) => h.name).slice(0, 3));
if (!hits.length) throw new Error('检索失败');

const id = b.write('rule', '测试规则：这是一条冒烟测试写入的规则。');
console.log('write ->', id);
const after = b.stats();
if (after.nodes < before.nodes) throw new Error('写入后节点数异常');

b.saveState({ 当前任务: '冒烟测试', 进度: '完成', 下一步: '无', 阻塞: '无', 未兑现承诺: '' });
const ctx = b.mainContext().text;
console.log('inject length', ctx.length);
if (!ctx.includes('冒烟测试') && !ctx.includes('测试规则')) throw new Error('注入内容没带上状态或规则');

b.addEdge({ src: 'person:100000001', dst: 'session:c2c:100000001', rel: 'member_of' });
console.log('edges', b.edgesOf('person:100000001').length);

b.close();
for (const p of [tmp, `${tmp}-wal`, `${tmp}-shm`]) rmSync(p, { force: true });
console.log('SMOKE OK');
