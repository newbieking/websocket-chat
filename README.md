# WebSocket Chat

一个全栈实时即时通信（IM）应用，支持 1 对 1 聊天、群组聊天、文件传输、在线状态、消息已读回执等功能，适配 PC 和移动端。

## 技术栈

### 前端 (`client/`)
- **React 19** + **Vite 6** + **TypeScript 5**
- **Tailwind CSS v4** 原子化样式
- **Socket.IO Client** 实时通信
- 响应式布局，断点 `768px` 区分 PC / 移动端

### 后端 (`server/`)
- **Node.js** + **Express 4** + **TypeScript 5**
- **Socket.IO 4** 实时推送（消息 / 在线状态 / 输入中 / 已读）
- **Prisma 5** ORM + **SQLite**（可切换 PostgreSQL）
- **JWT** 认证（access token + refresh token 轮换）
- **Zod** 请求校验
- **multer** 文件上传
- **Vitest** 测试框架

## 核心功能

- **实时消息**：文本、图片、文件消息，基于 Socket.IO 双向推送
- **会话管理**：1 对 1 聊天、群组创建与离开（群主自动转移）
- **消息顺序**：每条消息带 `seq`（会话内自增），客户端稳定排序
- **幂等发送**：`clientId` 去重，网络重试不会产生重复消息
- **已读回执**：按会话维度标记已读，未读数实时同步
- **在线状态**：多设备登录、状态广播（online / offline / busy / away）
- **输入中提示**：正在输入状态实时同步
- **文件存储**：本地文件系统 / S3 兼容存储抽象，支持图片和文件
- **认证系统**：JWT access token（15 分钟）+ refresh token（7 天）轮换
- **响应式 UI**：PC 三栏布局，移动端单栏切换

## 快速开始

### 环境要求
- Node.js 18+
- npm

### 1. 启动后端

```bash
cd server
npm install
cp .env.example .env   # 按需修改配置
npm run setup          # 生成 Prisma client + 迁移 + 种子数据
npm run dev            # http://localhost:4000
```

种子数据会创建 3 个测试账号：

| 用户名 | 密码 |
|--------|------|
| sarah | password123 |
| mike | password123 |
| emily | password123 |

### 2. 启动前端

```bash
cd client
npm install
npm run dev           # http://localhost:5173
```

前端开发服务器已配置代理，`/api` 和 `/files` 请求自动转发到 `http://localhost:4000`，无需处理跨域。

打开 http://localhost:5173，用种子账号登录即可体验。

## 项目结构

```
websocket-chat/
├── client/                    # 前端
│   ├── src/
│   │   ├── components/        # Sidebar, ChatWorkspace, InfoPanel, ImageViewer
│   │   ├── context/           # AuthContext 认证上下文
│   │   ├── hooks/            # useChat 状态管理, useMediaQuery 响应式
│   │   ├── lib/               # api.ts REST 客户端, socket.ts Socket.IO
│   │   ├── pages/            # AuthPage 登录页, ChatApp 主页面
│   │   └── types.ts
│   └── vite.config.ts         # 代理 /api, /files → localhost:4000
│
└── server/                    # 后端
    ├── prisma/
    │   ├── schema.prisma      # 数据模型定义
    │   ├── seed.ts            # 种子数据
    │   └── migrations/        # 数据库迁移
    ├── src/
    │   ├── auth/              # JWT 签发、中间件、注册/登录/刷新路由
    │   ├── conversation/      # 会话 CRUD、群组管理
    │   ├── message/           # 消息发送、历史查询、已读、撤回
    │   ├── realtime/          # Socket.IO 配置、事件处理、在线状态
    │   ├── storage/           # 文件存储抽象（local / S3）
    │   ├── cache/             # 缓存抽象（memory / Redis）
    │   ├── upload/            # 文件上传路由
    │   ├── user/              # 用户搜索
    │   ├── lib/               # prisma, http, logger, events 事件总线
    │   └── config/           # 环境配置
    └── tests/                 # auth + message 集成测试
```

## API 接口

### 认证

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/register` | 注册 |
| POST | `/api/auth/login` | 登录 |
| POST | `/api/auth/refresh` | 刷新 access token |
| POST | `/api/auth/logout` | 登出（吊销 refresh token） |
| GET | `/api/auth/me` | 获取当前用户信息 |

### 会话

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/conversations` | 会话列表 |
| GET | `/api/conversations/:id` | 会话详情 |
| POST | `/api/conversations/direct` | 创建或打开 1 对 1 聊天 |
| POST | `/api/conversations/group` | 创建群组 |
| DELETE | `/api/conversations/:id/leave` | 离开会话 |

### 消息

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/messages` | 发送消息（text / image / file） |
| GET | `/api/messages/history` | 分页历史消息 |
| POST | `/api/messages/read` | 标记会话已读 |
| POST | `/api/messages/:id/recall` | 撤回消息 |
| GET | `/api/messages/media` | 查询会话媒体（图片/文件） |

### 文件上传

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/upload/image` | 上传图片 |
| POST | `/api/upload/file` | 上传文件 |

### 用户

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/users/search` | 搜索用户 |

## 实时事件（Socket.IO）

### 客户端 → 服务端

| 事件 | 说明 |
|------|------|
| `conversation:join` | 加入会话房间 |
| `conversation:leave` | 离开会话房间 |
| `message:send` | 发送消息（实时通道） |
| `typing:start` | 开始输入 |
| `typing:stop` | 停止输入 |
| `presence:request` | 订阅用户在线状态 |

### 服务端 → 客户端

| 事件 | 说明 |
|------|------|
| `message:new` | 新消息推送 |
| `conversation:updated` | 会话列表更新（新消息/新成员） |
| `message:read` | 已读回执 |
| `typing:update` | 输入状态更新 |
| `presence:update` | 在线状态更新 |

## 数据模型

核心实体关系：

```
User ─┬─ ConversationMember ── Conversation ── Message
      │                          │
      ├─ RefreshToken             └─ seqCounter（消息顺序）
      │
      ├─ Friendship（双向）
      └─ FriendRequest
```

- **Conversation**：会话（`chat` 1 对 1 / `group` 群组），`seqCounter` 保证消息顺序
- **ConversationMember**：成员关系，含 `lastReadSeq` 已读游标和 `unreadCount` 未读数
- **Message**：消息，`seq` 会话内自增，`clientId` 幂等键，支持软删除和撤回
- **MessageRead**：已读回执记录

## 架构设计要点

### 并发安全
- 消息发送：`UPDATE conversation SET seqCounter = seqCounter + 1` 原子自增 + `@@unique([conversationId, seq])` 兜底
- 未读计数：与消息写入同事务，保证一致性
- 幂等性：`clientId` 去重，重试安全

### 实时推送解耦
持久化（service 层）与实时推送（socket 层）通过内部事件总线解耦：

```
HTTP 请求 → service（写库 + emit 事件）→ bus → socket.io fan-out → 各客户端
```

service 不依赖 socket，socket 不写库，职责清晰，测试独立。

### 在线状态
基于内存缓存（可替换 Redis），支持多设备同时登录。用户连接时加入 `user:<id>` 房间，状态变更广播给订阅者。

### 认证
- Access token 短期（15 分钟），放在 Authorization 头
- Refresh token 长期（7 天），带随机 `jti` 防止并发冲突
- 登出即吊销 refresh token

## 测试

```bash
cd server
npm test
```

集成测试覆盖认证流程和消息发送，使用独立测试数据库，单进程串行避免 SQLite 锁竞争。

## 配置说明

后端配置见 [`server/.env.example`](server/.env.example)，关键项：

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | 4000 | 服务端口 |
| `CLIENT_ORIGIN` | http://localhost:5173 | 允许的跨域源（逗号分隔多源） |
| `DATABASE_URL` | file:./dev.db | 数据库连接串 |
| `STORAGE_DRIVER` | local | 存储驱动（local / s3） |
| `STORAGE_PUBLIC_BASE` | /files | 文件访问基路径 |
| `CACHE_DRIVER` | memory | 缓存驱动（memory / redis） |
| `UPLOAD_MAX_FILE_MB` | 20 | 上传大小上限（MB） |

## 部署

### 生产环境配置
1. 修改 `DATABASE_URL` 为 PostgreSQL 连接串
2. 生成强随机 JWT 密钥
3. 设置 `STORAGE_DRIVER=s3` 并配置 S3 参数
4. 设置 `CACHE_DRIVER=redis` 并配置 `REDIS_URL`
5. 设置 `CLIENT_ORIGIN` 为前端域名（多源逗号分隔）

### 构建
```bash
# 后端
cd server && npm run build && npm start

# 前端
cd client && npm run build   # 产物在 client/dist/
```

生产环境建议用反向代理（Nginx）将 `/api`、`/files`、`/socket.io` 转发到后端，前端静态资源由 Nginx 直接服务，实现同源部署。

## License

MIT
