# 架构说明

## 总览

系统采用 Next.js App Router 的多路由 B 端架构。浏览器只访问本站页面与 Route Handler，Lovrabet TypeScript SDK 始终运行在 Node.js 服务端。

```text
Browser
  │
  ├─ /login
  ├─ /overview
  ├─ /products
  ├─ /growth
  └─ /workspace
        │
        ▼
Next.js Route Handlers
  ├─ auth
  ├─ products
  └─ BFF
        │  X-User-AK
        ▼
Lovrabet Runtime · app-93ad65ae
```

## 身份流程

1. 用户输入 Lovrabet 账号和个人 User AK。
2. `POST /api/auth/login` 用 AK 调用身份中心 `loginUserInfo`。
3. 返回的真实 `username` 必须与输入账号一致。
4. 服务端签发 JWE 会话 Cookie：
   - `dir + A256GCM`
   - `HttpOnly`
   - `SameSite=Lax`
   - 生产环境 `Secure`
   - 8 小时有效
5. `(app)` 服务端布局读取会话；未登录跳转 `/login`。
6. 每个业务请求按当前会话 AK 创建独立 SDK 客户端，不缓存用户凭证。

## 目录

```text
src/
  app/
    (app)/                已登录业务区
      layout.tsx          会话守卫、共享壳
      overview/page.tsx   经营总览
      products/page.tsx   商品中心
      growth/page.tsx     增长质量
      workspace/page.tsx  经营工作台
    api/
      auth/               登录、当前用户、退出
      datasets/products/  商品列表与详情
      bff/                固定只读 Backend Function
    login/page.tsx        独立登录页
  components/
    app-shell.tsx         侧栏、顶部期间、用户与退出
    login-form.tsx        账号 + AK 登录
    period-context.tsx    全局期间上下文
  lib/
    lovrabet/             应用目录、SDK 客户端、商品 Schema
    http.ts               统一错误、Origin、Zod 边界
    session.ts            JWE 编解码
    session.server.ts     Next.js Cookie 会话
tests/                    服务端与 React 交互测试
docs/                     架构、验证与截图
```

## API 边界

- 只暴露已知数据集和固定 BFF，不提供通用代理。
- 浏览器不能指定 `accessKey`、`appCode`、`scriptName` 或任意 `sqlCode`。
- 商品查询使用严格分页、筛选、字段白名单和主键。
- BFF 请求参数使用严格 Zod Schema。
- 上游成功响应必须通过运行时结构校验，否则返回 `502 INVALID_UPSTREAM_RESPONSE`。

## 全局期间

统计期间和对比期间保存在 URL：

```text
?period=2026-10&compare=2026-09
```

`AppShell` 读取 URL 并提供 `PeriodContext`，业务页面据此请求。刷新、收藏和前进后退均保持同一经营口径。

## 视觉系统

- 深海军蓝侧栏：`#12263F`
- 业务画布：`#F2F5F8`
- 数据面板：`#FFFFFF`
- 关键强调：`#F2B84B`
- 高密度账册表格、细分隔线、小圆角、极少阴影
- 桌面固定侧栏；移动端抽屉菜单
- 保留 focus、alert、表格滚动区和 reduced-motion
