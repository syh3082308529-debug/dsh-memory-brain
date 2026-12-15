# dsh-memory-brain

把「脑内星图」从 dsh-snowluma 里拆出来，做成任何 DSH 用户都能装的独立记忆插件。

- 一个 SQLite 文件，三张表：`nodes` / `edges` / `drawers`
- 四个工具：`remember` / `recall` / `memoryState` / `brainGraph`
- 每轮自动注入：控制中枢状态槽 + 硬规则（可关）
- 自带一份脱敏示例库 `seed/brain.db`

## 安装

### 方式一：装进 DSH（推荐）

1. 把仓库 clone 或下载到你喜欢的目录，例如 `C:\dsh\dsh-memory-brain`；
2. 打开 DSH 的「插件」页，点「添加插件」，选择这个目录；或者按下面的命令行方式安装；
3. 安装后 DSH 会自动应用包里的 `cordis.patch.yml`，重启或热加载后，agent 会多出 `remember`、`recall`、`memoryState`、`brainGraph` 四个工具，并在每轮看到状态槽和硬规则。

命令行安装（等价于「添加插件」）：

```powershell
cd "$env:USERPROFILE\.dsh\profiles\desktop"
pnpm add "file:C:/dsh/dsh-memory-brain"
```

然后把 `dsh-memory-brain` 加进 profile `package.json` 的 `dsh.profile.bundles`。

需要改数据库路径等配置时，在 profile 的 `cordis.patch.yml` 里按同一个 id 覆盖：

```yaml
- id: dsh-memory-brain
  name: dsh-memory-brain
  config:
    dbPath: 'C:/Users/<你>/qqdp/记忆/记忆库.db'
    injectContext: true
```

> 不要再用 `- insert:` 重复插入同一个节点：bundle 自带 `cordis.patch.yml` 已经插入了 `dsh-memory-brain`。

### 方式二：只用命令行

```bash
node bin/memory.mjs init --db C:\demo\brain.db
node bin/memory.mjs remember --kind rule --text "晚上 1 点到 8 点不主动打扰人" --db C:\demo\brain.db
node bin/memory.mjs recall "不打扰" --db C:\demo\brain.db
node bin/memory.mjs state --current "写代码" --progress "一半" --db C:\demo\brain.db
node bin/memory.mjs stats --db C:\demo\brain.db
```

要求 Node >= 22.5（用到内置 `node:sqlite`）。

## 数据模型

### nodes

| 字段 | 说明 |
| --- | --- |
| id | 形如 `rule:<hash>` / `person:<id>` / `event:<hash>` |
| type | fact / rule / promise / person / diary / session / account / event / material |
| name | 标题，检索会命中 |
| aliases | 别名数组（JSON） |
| attrs | 正文和扩展字段（JSON），`text` 是正文 |
| scope | global / 会话级 |
| supersedes | 被哪条替代 |
| importance | 0~1，影响注入排序 |
| updated_at | 更新时间 |

### edges

`src` / `dst` / `rel` / `weight` / `created_at`

常用关系：`happened_in`、`member_of`、`alias_of`、`promise_of`。

### drawers（抽屉 = 注入分区）

| 抽屉 | 类型 | 策略 | 容量 |
| --- | --- | --- | --- |
| 控制中枢 | session | state-slot:overwrite | 400 |
| 语言中枢 | session,person | always:full | 1600 |
| 硬规则 | rule | always:full | 1200 |
| 海马体 | event,promise | summary:one-line | 800 |
| 运动输出 | session | summary:quota | 120 |
| 枕叶 | material | search-only | 0 |
| 颞叶 | event | search-only | 0 |

策略含义：

- `state-slot:overwrite`：只保留最新状态，覆盖式
- `always:full`：每轮整段注入
- `summary:one-line`：每轮只注入一行摘要
- `summary:quota`：按配额注入摘要
- `search-only`：不主动注入，只参与检索

## 检索

`recall(query)` 先做实体匹配（人名、群名、账号、规则），再按关键词/相似度排序，返回：

- 命中词
- 相似度分数
- 边路径（这个节点和谁有关系）
- 120 字摘要

需要全文再传 `id`。

## 写记忆

`remember(kind, text)`：

- 重复内容自动合并，不会越写越乱
- `rule` 进硬规则抽屉，每轮注入
- `person` 需要传 `peerId`
- `promise` 带 `done` 字段，完成后标记

## 可视化（脑内全景）

自带一个 3D 全景页，按节点类型分区，点开能看每个区里最重要的条目：

```bash
node bin/brain-viz.mjs --db C:\Users\<你>\qqdp\记忆\记忆库.db --port 8790
# 浏览器打开 http://127.0.0.1:8790/
```

- 页面依赖的 three.js 已内置在 `viz/vendor/`，不连 CDN
- `/api/data` 返回实时结构（类型分区、条目、统计、抽屉）
- `/api/clock` 返回服务端时间；`/api/live` 返回计数
- 数据库变了刷新页面即可，不会自动轮询重建

## 真实星图结构（脱敏）

`seed/graph-stats.json` 是从一个真实使用的星图导出的**结构统计**：

- 节点/边/抽屉总数
- 节点类型分布（event/rule/session/person/account/promise/fact/material）
- 关系分布（happened_in/member_of/alias_of/promise_of）
- 抽屉配置
- 每条边的密度、事件占比

只有数字，没有名字、正文、聊天内容。用它对照自己的星图规模是否合理。

## 脱敏

`seed/brain.db` 是一份示例：

- 17 个节点、8 条边、7 个抽屉
- 样例人物/群/账号全是 `1000000xx`
- 没有任何真实聊天内容

初始化自己的库：

```bash
node bin/memory.mjs init --db C:\Users\<你>\qqdp\记忆\记忆库.db --force
```

## 注意

- 这是「数据 + 注入 + 检索」的骨架，不含 QQ/微信渠道
- `node:sqlite` 需要 Node 22.5+；DSH 自带运行时通常满足
- 注入内容会进 system prompt，规则别写太长
