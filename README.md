# MC Addon Studio

Minecraft 基岩版行为包（BP）/ 资源包（RP）在线可视化编辑器与 AI 辅助开发平台（Monorepo）。

## 目录结构

- `packages/bedrock` — 基岩版核心引擎（VFS、Manifest 生成、物品构建器、AJV + 跨文件引用校验、`.mcaddon` 导入导出）
- `apps/api` — Hono 后端服务、PostgreSQL (Drizzle ORM)、本地磁盘素材存储、OpenAI 兼容 AI 中转网关
- `apps/web` — Vite + React + TypeScript + Tailwind + Zustand + Monaco Editor 前端工作台

## 本地开发

使用 Node.js 22+ 和 pnpm。首次配置时复制 `.env.example` 为 `.env`，保留已有配置。填入以下三项。

| 变量 | 用途 |
| --- | --- |
| `ADMIN_USERNAME` | 初始管理员用户名，1–64 位 |
| `ADMIN_PASSWORD` | 初始密码，8–256 位，建议使用随机密码 |
| `SESSION_SECRET` | 会话签名密钥，生产环境至少 32 位。可运行 `node -p "require('node:crypto').randomBytes(32).toString('hex')"` 生成 |

```bash
pnpm install
pnpm --filter @mc-studio/bedrock build
docker compose up -d postgres
pnpm dev
```

使用已有 PostgreSQL 时跳过 Docker 命令，在 `.env` 设置 `DATABASE_URL`，指向为本网站创建的数据库。后端启动时自动执行 Drizzle 迁移。默认前端为 `http://localhost:5173`，后端为 `http://localhost:3001`。仅使用游客本机编辑可运行 `pnpm dev:web`。

## 账号与云端保存

- 数据库中没有管理员时，服务启动会按上述配置创建首个管理员。成功后可清空 `ADMIN_PASSWORD`。修改环境变量不会重置已有账号的密码。
- 在网站顶部点“登录”。管理员点击用户名，在“账号与云端”分配普通账号或停用、启用账号。没有公开注册入口。停用会撤销该账号的会话，项目保留。
- 游客项目保存在当前浏览器。登录后加载个人云端项目，新建、导入和编辑自动保存。需要迁移时，打开“项目管理 → 选择本机项目上传”，逐个上传副本。共用浏览器时，本机项目对同一浏览器配置文件的使用者可见。
- 项目保存请求上限为 64 MiB（含 Base64 编码）。同时编辑同一项目发生冲突时，可另存云端副本。离开前请确认顶部显示“已保存到云端”。
- 在「项目管理」中可永久删除非当前云端项目。确认后同时删除该项目的全部云端版本，不影响本机项目。要删除当前项目，请先切换项目。
- 自动保存只更新当前内容。在「历史版本」中可手动创建或删除云端版本，每个项目最多保留 50 个。达到上限后需先手动删除旧版本，不会自动清理。删除单个版本不改变当前内容。
- 备份或迁移时请同时保留 PostgreSQL 和 `ASSETS_DIR` 下的素材。默认开发目录为 `apps/api/.data/assets`。

## 账号额度

管理员在“账号与云端 → 账号列表 → 额度”里为每个账号单独设置额度。已有账号和新账号默认都有 1 GiB 云端空间、每日 50 美元 AI 预算、每日 100 次发送、滚动 60 秒内 10 次发送、最多同时运行 2 个任务。本人可在“账号与云端”查看当前用量。任一 AI 限额设为 0 会暂停新任务。

云端空间由当前项目和历史版本共同占用，在「账号与云端」分别显示。每份快照按文本、路径、项目名称、命名空间、选中路径和版本说明计量。二进制素材按原始字节数计算；同一份素材被多次引用只计一次，仍在当前项目中使用的计入项目，否则计入历史版本。旧项目首次统计或保存时补录大小。超额不会自动删除数据，只能保存总大小不增加的修改。单次保存的 64 MiB 请求限制仍适用。

每日次数和费用按北京时间零点重置。服务端接受一次发送即计一次，停止或失败也计次，内部工具步骤和重试不另计次数。每步按中转站返回的 Token 用量和 [OpenAI Standard 价格](https://developers.openai.com/api/docs/pricing/) 结算美元费用，达到预算后停止后续调用。已发出的步骤（含并发任务）可能使当天总费用超出预算。中转站未返回用量的请求无法结算。实际账单以服务商为准。

## AI 助手配置

编辑项目根目录的 `ai.config.json`。如果文件不存在，复制 `ai.config.example.json` 并重命名为 `ai.config.json`。请将密钥填入实际配置文件，模板中保留空值。

```json
{
  "baseURL": "https://api.openai.com/v1",
  "format": "responses",
  "models": ["gpt-6.2-sol", "gpt-6.3-astra"],
  "apiKey": ""
}
```

只有登录用户可以使用 AI 助手。请将 `baseURL` 和 `models` 换成中转服务的地址和支持的模型 ID。列表第一项为默认模型，浏览器会按账号记住用户选择的模型和思考等级。

直接填写模型 ID 时，可选模型默认、低、中、高、极高。选择“模型默认”会省略思考等级参数。如需限制某个模型的等级，可将该项写为 `{ "id": "模型 ID", "reasoningEfforts": ["low", "medium", "high"] }`。空数组表示只能使用模型默认值。旧配置中的单个 `model` 仍可使用，配置了 `models` 时以列表为准。

当前已配置上述两个模型的标准价。新增模型或调整单价时需同步更新 `apps/api/src/ai/pricing.ts`。没有单价的模型会拒绝调用，避免遗漏费用。

`format` 可填 `responses` 或 `chat`，分别使用 `/responses` 或 `/chat/completions`。中转服务和模型需要支持所选接口、函数调用及所选思考等级。服务端在每次请求时读取配置。仅在文件不存在时，本地后端才使用旧的 `AI_*` 环境变量。

## 生产部署（自建服务器）

```bash
cp .env.example .env
# 设置 .env 中的 SESSION_SECRET、ADMIN_USERNAME、ADMIN_PASSWORD，并准备好根目录的 ai.config.json
test -f ai.config.json || cp ai.config.example.json ai.config.json
docker compose up -d --build
```

生产环境通过 HTTPS 访问，以便浏览器接受安全会话 Cookie。Docker 使用 `pg_data` 和 `assets_data` 两个持久卷。首次部署前在 `.env` 设置独立的 `POSTGRES_PASSWORD`，不要使用示例密码。
