# Contributing

## 开发流程

```bash
npm ci
npm run dev
```

提交前运行：

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

## 约定

- 不在源码、测试、日志或文档中写入真实 User AK、Cookie 或会话密钥。
- Lovrabet SDK 只能在服务端模块或 Route Handler 依赖树中运行。
- 新增接口必须加入显式白名单，禁止通用代理。
- 上游数据必须经过运行时校验后再返回浏览器。
- 保持当前“墨蓝账册”视觉体系，不引入营销页式布局或大面积渐变。
- 行为改动先补测试，再实现最小修改。

## 提交内容

- 新接口：同时更新 README、架构文档和验证记录。
- 新页面：补充访问路径、加载、错误、空状态和移动端表现。
- 敏感配置：只更新 `.env.example` 中的占位说明。
