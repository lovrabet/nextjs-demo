# 验证记录

日期：**2026-12-07**  
目标应用：`app-93ad65ae`  
系统形态：多路由 Next.js 零售 B 端系统

> 总结：账号与 AK 双校验、未登录跳转、商品 API、两个只读 BFF 和四个业务页面均已通过真实只读验证。工程测试、类型检查、Lint 和生产构建通过。

## 1. 环境

- Node.js `v24.15.0`
- Next.js `16.5.0`
- `@lovrabet/sdk` 精确版本 `3.0.3-beta.1`
- Runtime：`https://runtime.lovrabet.com/api/runtime`
- 身份中心：`https://runtime.lovrabet.com/api/auth`
- 真实身份：`demo account`（Lovrabet 身份中心返回）

本记录不保存 AK、Cookie 或完整业务响应。

## 2. 工程检查

| 命令 | 实际结果 |
| --- | --- |
| `npm test` | 通过；**9/9 个测试文件，161/161 项测试** |
| `npm run typecheck` | 通过 |
| `npm run lint` | 通过 |
| `npm run build` | 通过；构建包含登录页和四个业务页面 |

## 3. 真实系统验证

| 检查项 | 状态 | 脱敏结果 |
| --- | --- | --- |
| 未登录访问 `/overview` | 已通过 | HTTP 307，跳转 `/login` |
| 输入 `demo account` + 对应 AK | 已通过 | HTTP 200，建立加密 HttpOnly 会话 |
| 账号与 AK 不匹配 | 已通过 | HTTP 401 `ACCOUNT_MISMATCH`，不建立可用会话 |
| `/overview` HTML | 已通过 | 携带有效会话返回 HTTP 200 |
| `/products` HTML | 已通过 | 携带有效会话返回 HTTP 200 |
| `/growth` HTML | 已通过 | 携带有效会话返回 HTTP 200 |
| `/workspace` HTML | 已通过 | 携带有效会话返回 HTTP 200 |
| 商品列表 API | 已通过 | HTTP 200；8 行，总数 8 |
| 增长质量 BFF | 已通过 | HTTP 200；10 个指标 |
| 经营工作台 BFF | 已通过 | HTTP 200；13 个指标 |
| 浏览器刷新、退出、菜单切换 | 待人工交互复验 | 页面结构和会话跳转已验证 |
| 商品写操作 | 未执行 | 系统首版商品中心只读 |

## 4. 页面与设计

- 登录页采用“墨蓝账册”双栏视觉：深海军蓝品牌区 + 浅色身份表单。
- 业务布局包含 238px 固定侧栏、四个菜单、顶部全局期间、当前用户与退出。
- 移动端提供抽屉式菜单。
- 商品中心支持关键词、品类、状态筛选、分页、详情抽屉，保持只读。
- 经营总览、增长质量、经营工作台共享 URL 中的期间与对比期间。
- 表格滚动区、表单 label、错误 alert、键盘焦点和 reduced-motion 已覆盖。

## 5. 凭证与阻塞历史

- 早期两个测试 AK 均被平台以 `401 / 201 / AK认证失败，无效的AK` 拒绝。
- 随后使用本机已确认的 `demo account` 生产身份完成真实只读验证。
- 商品响应曾因字段白名单漏掉主键 `id` 而校验失败，现已修复。
- Custom SQL 未纳入首版；使用只读 BFF `retailGrowthQuality` 替代。
- 不猜测 `dbId`、物理表或 `sqlCode`，未创建或推送 SQL。

## 6. 证据边界

本记录只保留命令状态、页面状态、计数和脱敏错误。AK、Cookie、完整业务数据与用户敏感信息均未写入文档。
