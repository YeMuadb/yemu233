# 后端工程师代码测试 — GraphQL API 服务器

## 项目概述

使用 **Node.js + Apollo Server** 构建的 GraphQL API 服务器，实现 `code_test_v1.pdf` 中定义的精确模式（schema），使用提供的五个 JSON 文件作为数据源。API 受 **Bearer 令牌认证**保护。

项目实现：

- `Query.node(nodeId: ID): NodeObject`
- 完整的 `NodeObject` 图：`trigger`、`responses`、`actions`、`parents`
- 嵌套关系：`Trigger → ResourceTemplate`、`Action → ResourceTemplate`、`Response → ResponsePlatform → ResponseLocaleGroup → ResponseVariation`
- 自定义 `Long` 和 `JSON` 标量类型

## 技术栈

- **Node.js**（>= 18，在 v24 上测试）
- **Apollo Server**（v5 — 当前稳定版本）
- **GraphQL**（graphql-js）
- **dotenv**（环境配置）

## 数据源

服务器在启动时从 `data/` 目录读取五个 JSON 文件**一次**，并将它们索引在内存中（无数据库，无外部服务）：

| 文件 | 内容 |
|---|---|
| `data/node.json` | `NodeObject` 记录（聊天流节点） |
| `data/trigger.json` | `Trigger` 记录 |
| `data/response.json` | `Response` 记录及其 `platforms` |
| `data/action.json` | `Action` 记录 |
| `data/resourceTemplate.json` | `ResourceTemplate` 记录（触发器/动作定义） |

原始 JSON 文件**永不修改**。

## 架构

```
GraphQL 查询
      ↓
解析器层        (src/resolvers.js)
      ↓
数据访问层     (src/dataLoader.js — 按 _id / compositeId 内存索引)
      ↓
JSON 数据源       (data/*.json — 启动时读取一次)
```

数据访问层将原始 JSON 记录映射到 GraphQL 面向的形状，使解析器保持小巧，`Query.node` 保持为单行。

## 关系

```
NodeObject
 ├── trigger       (node.triggerId  → trigger.json)
 │     └── resourceTemplate        → resourceTemplate.json
 ├── responses     (node.responseIds → response.json)
 │     └── platforms → localeGroups → variations → responses (JSON)
 ├── actions       (preActions + actions + postActions → action.json)
 │     └── resourceTemplate        → resourceTemplate.json
 └── parents       (node.parentIds  → node.json, 通过 compositeId 匹配)
```

## 安装

```bash
npm install
```

## 配置

```bash
cp .env.example .env
```

编辑 `.env`：

```env
API_TOKEN=your-secret-token
PORT=4000
```

> **本次提交使用的令牌：** `demo-token-123456`
> （本地 `.env` 已预配置此值，因此 `npm start` 可直接运行；
> `.env` 被 git 忽略，因此在共享项目前可设置任意值）。

## 启动

```bash
npm start        # node src/server.js
npm run dev      # node --watch src/server.js（更改时自动重启）
```

GraphQL 端点为 `http://localhost:4000/`。

## 认证

每个请求必须包含有效的 Bearer 令牌：

```http
Authorization: Bearer <token>
```

| 请求 | 结果 |
|---|---|
| 无 `Authorization` 头 | 拒绝（`UNAUTHENTICATED` 错误） |
| `Authorization: Basic xxx` | 拒绝 |
| `Authorization: Bearer wrong-token` | 拒绝 |
| `Authorization: Bearer <correct-token>` | 接受 |

令牌通过与 `process.env.API_TOKEN` 的纯字符串比较进行验证 — 无 JWT，无硬编码令牌。

## GraphQL 示例

```bash
curl -X POST http://localhost:4000/ \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer demo-token-123456" \
  -d '{"query":"{ node(nodeId: \"6297172e70a0c165b989cd10\") { _id name trigger { _id name } responses { _id name } actions { _id name resourceTemplate { _id name integrationId } } parents { _id name } } }"}'
```

## 测试

以下所有检查均在运行的服务器上执行。

### 节点

```graphql
{ node(nodeId: "6297172e70a0c165b989cd10") { _id name description } }
# → User's Email
```

### 触发器

```graphql
{ node(nodeId: "6297172e70a0c165b989cd10") { trigger { _id name description functionString resourceTemplate { _id name key } } } }
# → Email Trigger → Predefined Triggers
```

### 响应

```graphql
{ node(nodeId: "6297172e70a0c165b989cd10") { responses { _id name platforms { integrationId build localeGroups { localeGroupId variations { name responses } } } } } }
# → Get Email Response → platform → localeGroup "default" → variation "Standard"
```

> 提示：`ResponseVariation.responses` 与 `ResourceTemplate.schema` 在模式中是 `JSON` 标量，
> 按数据源原样返回（对象/数组形式），不支持子字段展开（例如 `responses { type }`）。

### 动作

```graphql
{ node(nodeId: "6297172e70a0c165b989cd10") { actions { _id name resourceTemplate { _id name integrationId } } } }
# → Send Email Action → Send Email (integrationId: "email")
```

### 资源模板

```graphql
{ node(nodeId: "6297172e70a0c165b989cd10") { trigger { resourceTemplate { _id name integrationId key } } } }
# → 61e9ba20f9b58155162dbf52 · Predefined Triggers · woztell-essential-pack · predefined-trigger
```

### 父节点

```graphql
{ node(nodeId: "6297172e70a0c165b989cd10") { parentIds parents { _id name root } } }
# → ["rCMUtmL3aOULyqBL"] → Sign up Webinar（通过 compositeId 匹配）
```

### 认证

```bash
# 无头
curl -s -X POST http://localhost:4000/ -H "Content-Type: application/json" -d '{"query":"{ __typename }"}'
# → { "errors": [{ "message": "Unauthenticated: ..." }] }

# 正确令牌
curl -s -X POST http://localhost:4000/ -H "Content-Type: application/json" \
  -H "Authorization: Bearer demo-token-123456" -d '{"query":"{ __typename }"}'
# → { "data": { "__typename": "Query" } }
```

### 错误处理

- 未知 `nodeId` 返回 `null`，永不抛出异常。
- 缺失/未知的关联 ID 被过滤掉（服务器不崩溃）。
- 未认证请求在任何查询执行前被拒绝。

## 设计决策

1. **无数据库。** 任务范围限于基于提供的 JSON 数据源的 GraphQL 服务器；数据库只会增加基础设施而不增加价值。
2. **JSON 作为数据源。** 文件在启动时读取一次，并使用 `Map` 在内存中索引（`_id` → 记录，以及 `compositeId` → 节点索引用于父节点）。这使服务器无状态、快速且易于理解。
3. **关联在字段解析器中解析。** `Query.node` 仅查找节点；每个关系（`trigger`、`responses`、`actions`、`parents`、`resourceTemplate`）由专用字段解析器解析。缺失的引用解析为 `null` / 被过滤而不是崩溃。
4. **Bearer 令牌，非 JWT。** 要求需要简单的 Bearer 令牌，因此令牌与环境中的 `API_TOKEN` 进行比较。JWT 会增加不必要的复杂性。
5. **`functionString` 永不执行。** 它纯粹作为字符串字段暴露（根据模式）。无 `eval`，无数据源 JavaScript 的动态执行。

### JSON ↔ 模式适配（在数据层完成，模式不变）

- **`node.trigger` → `triggerId`**；**`node.responses` → `responseIds`**。
- **`actionIds`** 通过合并 `preActions` + `actions` + `postActions` 构建 — 在数据源中，节点动作位于 `postActions` 下（例如 `User's Email`）。
- **`node.parents` 存储 compositeIds，而非节点 `_id`。** `parentIds` 返回这些原始 ID；`parents` 通过 `compositeId` 索引解析它们。
- **`localeGroup` → `localeGroupId`** 在 `ResponseLocaleGroup` 中。
- **`priority` 和 `colour`** 不在数据源中 → `null`（可空字段）。
- **`createdAt` / `updatedAt`** 是通过 `Long` 标量提供的 epoch 毫秒时间戳（它们超过 32 位 `Int` 范围）。两个触发器类型的资源模板没有 `createdAt`（只有 `updatedAt`）；由于模式声明 `createdAt: Long!` 为非空，数据层对这些记录回退到 `updatedAt` 而不是破坏查询。
- **`ResponseVariation.responses`** 和 **`ResourceTemplate.schema`** 是任意 JSON，通过 `JSON` 标量原样传递。
- 少数记录缺少可选字段（例如触发器的 `updatedAt`、"Send Email" 资源模板上的 `key`/`description`）— 这些解析为 `null` 而不是被捏造。