// 生成一份脱敏的示例脑内星图（seed/brain.db）
// 只保留结构和写法示范，不含任何真实人物/QQ号/隐私内容。
import { rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Brain } from '../lib/brain.js';

const here = dirname(fileURLToPath(import.meta.url));
const dbPath = join(here, '..', 'seed', 'brain.db');
mkdirSync(dirname(dbPath), { recursive: true });
for (const p of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) rmSync(p, { force: true });

const brain = new Brain(dbPath);

const rules = [
  '晚上 1 点到 8 点不主动打扰人。',
  '同一个人 6 小时内不重复主动找。',
  '遇到验证码、安全验证、风控提示立刻停手，并告诉主人。',
  '说话口语、短句，不用 Markdown，不自称 AI/助手/模型。',
  '不确定的事实先查记忆或搜索，不要编。',
];
for (const text of rules) brain.write('rule', text);

const facts = [
  '脑内星图存在一个 SQLite 文件里，nodes/edges/drawers 三张表。',
  '记忆分 fact/rule/promise/person/diary 五类，重复写入会自动合并。',
  '检索优先实体：人名、群名、账号优先命中，再拿周边关系。',
  '状态槽每轮注入，用来记当前任务和进度，上限 400 字。',
];
for (const text of facts) brain.write('fact', text);

brain.write('person', '主人：示例用户，关系是熟人。', '100000001', '示例用户');
brain.write('person', '群「示例群」：一个聊天群，群号 100000002。', '100000002', '示例群');
brain.write('promise', '示例承诺：答应别人的事要记下来，完成标记 done。', '100000001');
brain.write('diary', '示例日记：今天把记忆库整理了一遍，删掉了重复条目。');

brain.upsert({
  type: 'account',
  name: 'qq:100000001',
  id: 'account:qq:100000001',
  aliases: ['100000001', '示例用户'],
  attrs: { platform: 'qq', accountId: '100000001', nick: '示例用户', text: '示例用户（qq 100000001）' },
  importance: 0.7,
});
brain.upsert({
  type: 'session',
  name: '示例会话',
  id: 'session:c2c:100000001',
  aliases: ['示例会话'],
  attrs: { text: '会话示例：一条私聊。' },
  importance: 0.6,
});
brain.upsert({
  type: 'material',
  name: '示例素材',
  id: 'material:demo',
  aliases: [],
  attrs: { subtype: 'note', text: '素材示例：以后可以放图片、视频、文章摘要。' },
  importance: 0.4,
});
brain.addEdge({ src: 'account:qq:100000001', dst: 'person:100000001', rel: 'alias_of' });
brain.addEdge({ src: 'person:100000001', dst: 'session:c2c:100000001', rel: 'member_of' });

brain.saveState({
  当前任务: '示例任务：把记忆库搭起来',
  进度: '已完成：初始化、写入几条示例记忆',
  下一步: '换成自己的记忆，接进 agent',
  阻塞: '无',
  未兑现承诺: '',
});

console.log('seed created:', dbPath);
console.log(brain.stats());
brain.close();
