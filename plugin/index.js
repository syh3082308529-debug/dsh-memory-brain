/**
 * dsh-memory-brain — 把「脑内星图」作为独立 DSH 插件使用。
 *
 * 提供三个工具（remember / recall / memoryState）+ 每轮注入状态槽与硬规则。
 * 数据存在一个 SQLite 文件里（默认 ~/qqdp/记忆/记忆库.db），三表：nodes / edges / drawers。
 */
import { Schema } from '@deepseek-ai/cordis';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { Brain } from '../lib/brain.js';

export const name = 'dsh-memory-brain';
export const inject = ['tools'];

export const Config = Schema.object({
  dbPath: Schema.string()
    .default(join(homedir(), 'qqdp', '记忆', '记忆库.db'))
    .description('脑内星图 SQLite 文件路径'),
  injectContext: Schema.boolean()
    .default(true)
    .description('每轮把控制中枢状态槽 + 硬规则注入 system prompt'),
});

function renderText(v) {
  return [{ type: 'text', text: String(v?.text ?? '') }];
}

export async function apply(ctx, config) {
  const dbPath = String(config.dbPath || join(homedir(), 'qqdp', '记忆', '记忆库.db'));
  mkdirSync(dirname(dbPath), { recursive: true });
  const brain = new Brain(dbPath);
  const tools = ctx.tools;
  if (!tools?.register) return;

  tools.register({
    name: 'remember',
    description: '写一条记忆进脑内星图（SQLite）：fact/rule/promise/person/diary。重复内容会自动合并。',
    parameters: {
      type: 'object',
      properties: {
        kind: { type: 'string', description: 'fact | rule | promise | person | diary' },
        text: { type: 'string', description: '内容，一句话' },
        peerId: { type: 'string', description: 'person 类型：对方 id' },
        peerName: { type: 'string', description: 'person 类型：昵称' },
      },
      required: ['kind', 'text'],
    },
    output: { schema: { type: 'object', properties: { ok: { type: 'boolean' }, text: { type: 'string' } } }, render: (_a, v) => renderText(v) },
    async execute(args) {
      const kind = String(args.kind ?? '').trim();
      if (!['fact', 'rule', 'promise', 'person', 'diary'].includes(kind)) {
        return { ok: false, text: 'kind 只能是 fact/rule/promise/person/diary' };
      }
      const text = String(args.text ?? '').trim();
      if (!text) return { ok: false, text: 'text 不能为空' };
      try {
        const before = brain.stats().nodes ?? 0;
        const id = brain.write(kind, text, String(args.peerId ?? 'self'), args.peerName ? String(args.peerName) : undefined);
        const after = brain.stats().nodes ?? 0;
        return { ok: true, text: `已写入 ${id}（${after > before ? '新增' : '合并到已有条目'}）` };
      } catch (error) {
        return { ok: false, text: `写入失败：${error instanceof Error ? error.message : String(error)}` };
      }
    },
  });

  tools.register({
    name: 'recall',
    description: '查脑内星图：给 query 检索，给 id 取全文。结果带命中词、相似度、边路径和摘要。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '检索词，空格分多个词' },
        id: { type: 'string', description: '节点 id，取全文' },
        type: { type: 'string', description: '限定类型：fact/rule/person/session/event/promise/account/material' },
      },
    },
    output: { schema: { type: 'object', properties: { ok: { type: 'boolean' }, text: { type: 'string' } } }, render: (_a, v) => renderText(v) },
    async execute(args) {
      try {
        const id = String(args.id ?? '').trim();
        if (id) {
          const node = brain.get(id);
          if (!node) return { ok: false, text: `没有 id=${id}` };
          const edges = brain.edgesOf(id).map((e) => `${e.rel}: ${e.src} → ${e.dst}`).join('\n');
          return { ok: true, text: `[${node.type}] ${node.name}（${node.id}）\n${String(node.attrs.text ?? '')}\n---\n关系：\n${edges || '（无）'}` };
        }
        const hits = brain.search(String(args.query ?? ''), {
          limit: 6,
          type: args.type ? String(args.type) : undefined,
        });
        if (!hits.length) return { ok: false, text: '没查到；换个词或传 id 取全文' };
        return {
          ok: true,
          text: hits
            .map(
              (h) =>
                `${h.id} [${h.type}] ${h.name}\n  score=${h.score} 命中=${h.matched.join('、')}\n  ${h.summary}${h.path ? `\n  路径：${h.path}` : ''}`,
            )
            .join('\n\n'),
        };
      } catch (error) {
        return { ok: false, text: `检索失败：${error instanceof Error ? error.message : String(error)}` };
      }
    },
  });

  tools.register({
    name: 'memoryState',
    description: '写控制中枢状态槽（覆盖式）：当前任务、进度、下一步、阻塞、未兑现承诺。每轮注入。',
    parameters: {
      type: 'object',
      properties: {
        current: { type: 'string', description: '当前任务' },
        progress: { type: 'string', description: '进度' },
        next: { type: 'string', description: '下一步' },
        blockers: { type: 'string', description: '阻塞' },
        promises: { type: 'string', description: '未兑现承诺' },
      },
    },
    output: { schema: { type: 'object', properties: { ok: { type: 'boolean' }, text: { type: 'string' } } }, render: (_a, v) => renderText(v) },
    async execute(args) {
      try {
        brain.saveState({
          当前任务: String(args.current ?? ''),
          进度: String(args.progress ?? ''),
          下一步: String(args.next ?? ''),
          阻塞: String(args.blockers ?? ''),
          未兑现承诺: String(args.promises ?? ''),
        });
        return { ok: true, text: '状态槽已更新' };
      } catch (error) {
        return { ok: false, text: `写入失败：${error instanceof Error ? error.message : String(error)}` };
      }
    },
  });

  tools.register({
    name: 'brainGraph',
    description: '查看脑内星图概览：节点/边/抽屉统计，或导出子图 JSON。',
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: '导出节点上限，默认 50' },
        export: { type: 'boolean', description: 'true 时返回子图 JSON 文本' },
      },
    },
    output: { schema: { type: 'object', properties: { ok: { type: 'boolean' }, text: { type: 'string' } } }, render: (_a, v) => renderText(v) },
    async execute(args) {
      try {
        const stats = brain.stats();
        if (args.export) {
          const g = brain.graph(Number(args.limit ?? 50));
          return { ok: true, text: JSON.stringify(g, null, 1) };
        }
        const byType = Object.entries(stats.byType ?? {}).map(([k, v]) => `${k}:${v}`).join(' ');
        return { ok: true, text: `节点 ${stats.nodes} 边 ${stats.edges} 抽屉 ${stats.drawers}\n${byType}` };
      } catch (error) {
        return { ok: false, text: `统计失败：${error instanceof Error ? error.message : String(error)}` };
      }
    },
  });

  if (config.injectContext) {
    ctx.on('system-prompt/assemble', async (assembly, _context, next) => {
      const assembled = await next();
      try {
        const main = brain.mainContext();
        if (!main?.text) return assembled;
        return {
          ...assembled,
          sections: [...(assembled.sections ?? []), { name: 'dsh-memory-brain:main', order: 91, text: main.text }],
        };
      } catch {
        return assembled;
      }
    });
  }
}
