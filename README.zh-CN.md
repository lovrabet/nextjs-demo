# Lovrabet Next.js Retail Demo

[English](README.md) | 简体中文

一个可直接作为案例学习的企业零售 B 端系统，展示如何用 **Next.js App Router** 和 **Lovrabet TypeScript SDK** 复用一个真实企业平台的身份、权限和数据能力。

![登录页](docs/images/login.png)

> 这是一个案例项目，不是 Lovrabet 官方模板。默认连接示例应用 `app-93ad65ae`，需要有效的 Lovrabet 账号和该应用访问权限才能读取真实数据。

## 这个案例展示了什么

- 独立 B 端登录：账号 + 个人 User AK，服务端校验二者属于同一用户。
- 真实身份透传：每个请求使用当前用户的 AK 创建独立 SDK 客户端，不在服务端保存全局特权身份。
- 多路由业务系统：侧栏、顶部全局期间、四个业务页面。
- 数据接口分层：商品 Instant API、两个固定只读 Backend Function。
- 服务端响应校验：所有上游成功响应都经过 Zod，异常结构不会被当作 200 返回。
- 安全会话：JWE、HttpOnly、SameSite、生产 Secure、8 小时过期。
- 完整自动化测试和 GitHub Actions CI。

## 页面

| 路径 | 页面 | 数据来源 |
| --- | --- | --- |
| `/login` | 账号 + User AK 登录 | Lovrabet 身份中心 |
| `/overview` | 经营总览 | `getRetailWorkspace` + `retailGrowthQuality` |
| `/products` | 商品中心 | 商品数据集 Instant API |
| `/growth` | 增长质量 | `retailGrowthQuality` |
| `/workspace` | 经营工作台 | `getRetailWorkspace` |

统计期间和对比期间保存在 URL：

```text
?period=2026-10&compare=2026-09
```

## 技术栈

- Node.js 24
- Next.js 16.5
- React 19
- TypeScript 5.9
- `@lovrabet/sdk@3.0.3-beta.1`
- Zod 4
- `jose` 6
- Vitest 5 + Testing Library

## 快速开始

```bash
npm ci
cp .env.example .env.local
openssl rand -hex 32
```

把生成的随机值填入 `.env.local`：

```dotenv
SESSION_SECRET=替换为openssl生成的随机会话密钥
LOVRABET_RUNTIME_DOMAIN=https://runtime.lovrabet.com/api/runtime
```

启动：

```bash
npm run dev
```

打开 http://localhost:3000，输入 Lovrabet 账号和个人 User AK。

> 不要在任何文件中提交真实 User AK。它是个人凭证，不是应用级配置。

## 项目结构

```text
src/
  app/
    (app)/                已登录业务区
      layout.tsx          会话守卫与共享壳
      overview/           经营总览
      products/           商品中心
      growth/             增长质量
      workspace/          经营工作台
    api/
      auth/               登录、当前用户、退出
      datasets/products/  商品列表与详情
      bff/                固定只读 Backend Function
    login/                独立登录页
  components/             业务壳、登录表单、期间上下文
  lib/
    lovrabet/             应用目录、SDK 客户端、商品契约
    session.ts            JWE 会话
    session.server.ts     Next.js Cookie 会话
    http.ts               错误、Origin、Zod 边界
tests/                    服务端与 React 交互测试
docs/
  architecture.md         架构和数据流
  verification.md         验证记录
  images/                 文档截图
```

## API

| 方法 | 路由 | 说明 |
| --- | --- | --- |
| `POST` | `/api/auth/login` | 校验账号与 AK 匹配，签发会话 |
| `GET` | `/api/auth/me` | 当前已验证用户 |
| `POST` | `/api/auth/logout` | 清除会话 |
| `GET` | `/api/datasets/products` | 商品筛选、分页、字段白名单 |
| `GET` | `/api/datasets/products/:id` | 商品详情 |
| `POST` | `/api/bff/growth-quality` | 固定调用 `retailGrowthQuality` |
| `POST` | `/api/bff/workspace` | 固定调用 `getRetailWorkspace` |

接口只暴露显式白名单，不提供通用 Lovrabet 代理。

## 开发命令

```bash
npm run dev        # 开发服务器
npm test           # 全量测试
npm run typecheck  # TypeScript
npm run lint       # ESLint
npm run build      # 生产构建
npm run check      # 依次执行测试、类型、Lint、构建
```

## 安全设计

- 未登录访问业务页，服务端布局直接跳转 `/login`。
- 输入账号必须等于 AK 对应的真实 `username`，否则 `401 ACCOUNT_MISMATCH`。
- AK 只存在于服务端加密会话中，不写入浏览器可读存储。
- SDK 只在 Node.js Route Handler 中运行。
- 无权限保留 `403`，不会降级为服务账号。
- 上游成功响应结构异常返回 `502 INVALID_UPSTREAM_RESPONSE`。
- 默认只读；商品中心不提供写操作入口。

## 部署

项目可部署到任意支持 Node.js 24 的平台。至少配置：

```text
SESSION_SECRET
LOVRABET_RUNTIME_DOMAIN
```

生产环境必须使用 HTTPS。当前案例未包含数据库、限流、审计日志或企业 SSO，正式生产接入时应按组织安全规范补充。

## 文档

- [架构说明](docs/architecture.md)
- [验证记录](docs/verification.md)
- [贡献指南](CONTRIBUTING.md)

## License

[MIT](LICENSE)
