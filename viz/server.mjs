// 脑内星图可视化服务：读 SQLite 三表，给全景页提供 /api/data。
// 用法：node viz/server.mjs --db <记忆库.db> [--port 8790]
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, relative } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : fallback;
};
const DB = arg('--db', join(homedir(), 'qqdp', '记忆', '记忆库.db'));
const PORT = Number(arg('--port', 8790));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

let db = null;
function open() {
  if (!db && existsSync(DB)) db = new DatabaseSync(DB, { readOnly: true });
  return db;
}

const TYPE_META = {
  rule: { name: '硬规则', color: '#ff6b6b', pos: [0, 1.7, 0.3], summary: '每轮注入的硬规则与边界。', order: 1 },
  fact: { name: '长期事实', color: '#4ecdc4', pos: [2.2, 0.6, 0.6], summary: '稳定成立的事实、口径和背景。', order: 2 },
  person: { name: '人物/群', color: '#6ea8ff', pos: [-2.3, 0.7, 0.5], summary: '认识的人、群，以及他们和你的关系。', order: 3 },
  account: { name: '账号', color: '#9b8cff', pos: [-1.6, 1.2, -1.2], summary: '平台账号与真人身份的对应关系。', order: 4 },
  session: { name: '会话', color: '#7bd88f', pos: [0.4, -0.5, -1.4], summary: '私聊、群聊、记录文件对应的会话。', order: 5 },
  promise: { name: '承诺', color: '#ffd166', pos: [1.6, 1.3, -1.0], summary: '答应过别人的事，完成后标记。', order: 6 },
  event: { name: '事件/日记', color: '#b0b7c3', pos: [-0.6, -1.6, 1.0], summary: '发生过的事、日记、聊天流水摘要。', order: 7 },
  material: { name: '素材', color: '#f78fb3', pos: [2.0, -1.4, 1.2], summary: '图片、视频、文章等素材索引。', order: 8 },
};

function summarize(text, max = 90) {
  if (!text) return '';
  const first = String(text).split('\n').find((l) => l.trim()) || '';
  return first.length > max ? first.slice(0, max) + '…' : first;
}

function buildData() {
  const conn = open();
  const now = (() => {
    let t = 0;
    for (const f of [DB, DB + '-wal']) { try { t = Math.max(t, statSync(f).mtimeMs); } catch {} }
    return t ? new Date(t).toISOString() : new Date().toISOString();
  })();
  if (!conn) return { generatedAt: now, stats: {}, regions: [], extraLinks: [], error: 'db not found: ' + DB };

  const counts = Object.fromEntries(conn.prepare('select type, count(*) c from nodes group by type').all().map((r) => [r.type, r.c]));
  const regions = [];
  for (const [type, meta] of Object.entries(TYPE_META)) {
    const total = counts[type] ?? 0;
    if (!total) continue;
    const rows = conn
      .prepare("select id,name,attrs,importance from nodes where type=? order by importance desc, updated_at desc limit 12")
      .all(type);
    const children = rows.map((r) => {
      let attrs = {};
      try { attrs = JSON.parse(r.attrs || '{}'); } catch {}
      const title = String(r.name || r.id).slice(0, 28);
      return {
        id: r.id,
        name: title,
        badge: String(attrs.section || attrs.subtype || ''),
        status: 'active',
        detail: [summarize(attrs.text), r.id],
        items: [],
      };
    });
    regions.push({
      id: type,
      name: meta.name,
      badge: `${total} 条`,
      color: meta.color,
      pos: meta.pos,
      weight: meta.order,
      summary: meta.summary,
      children,
      details: [`类型：${type}`, `共 ${total} 条，展示最重要的 ${children.length} 条`],
    });
  }
  regions.sort((a, b) => TYPE_META[a.id].order - TYPE_META[b.id].order);

  const edges = conn.prepare('select rel, count(*) c from edges group by rel order by c desc').all();
  const stats = Object.fromEntries(Object.entries(TYPE_META).filter(([t]) => counts[t]).map(([t, m]) => [m.name, counts[t]]));
  stats['关系边'] = conn.prepare('select count(*) c from edges').get().c;
  stats['抽屉'] = conn.prepare('select count(*) c from drawers').get().c;

  return {
    generatedAt: now,
    stats,
    regions,
    extraLinks: [],
    drawers: conn.prepare('select brain,types,strategy,capacity from drawers order by rowid').all(),
    edges,
    source: DB,
  };
}

function json(res, status, payload) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(payload));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/api/data') return json(res, 200, buildData());
  if (url.pathname === '/api/clock') {
    const now = new Date();
    return json(res, 200, { now: now.toISOString(), local: now.toLocaleString('zh-CN'), tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
  }
  if (url.pathname === '/api/live') {
    try {
      const conn = open();
      const counts = conn ? Object.fromEntries(conn.prepare('select type, count(*) c from nodes group by type').all().map((r) => [r.type, r.c])) : {};
      return json(res, 200, { ok: true, counts, db: DB, mtime: existsSync(DB) ? statSync(DB).mtime.toISOString() : null });
    } catch (e) {
      return json(res, 500, { ok: false, error: String(e) });
    }
  }
  if (url.pathname === '/health') return json(res, 200, { ok: true });

  const rel = normalize(decodeURIComponent(url.pathname === '/' ? '/脑内全景.html' : url.pathname)).replace(/^([/\\])+/, '');
  if (rel.includes('..')) { res.writeHead(400).end('bad path'); return; }
  const file = join(here, rel);
  if (!file.startsWith(here)) { res.writeHead(400).end('bad path'); return; }
  if (!existsSync(file)) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found: ' + rel); return; }
  if (rel.endsWith('脑内全景.html')) {
    const html = injectPageData(readFileSync(file, 'utf8'));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' }).end(readFileSync(file));
});

const DATA_PLACEHOLDER = /const DATA = \{[\s\S]*?\};/;
function injectPageData(html) {
  const data = JSON.stringify(buildData());
  return html.replace(DATA_PLACEHOLDER, 'const DATA = ' + data + ';');
}
server.listen(PORT, '127.0.0.1', () => {
  console.log(`[brain-viz] http://127.0.0.1:${PORT}/  db=${DB}`);
});
