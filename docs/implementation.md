# 实现说明

## 环境

- Node.js 18+、Go 1.21+、**本地 MySQL 8**、Circom 2
- `npm install`

## 构建

```bash
npm run circuit:all
npm run compile
```

## 运行

```bash
npm test
npm run test:age-flow
npm run db:up
npm run auth:dev           # :8080
npm run issuer-api:dev     # :3001 内网
npm run issuer:dev         # :5173
npm run verify:dev         # :5174
```

详见根目录 `README.md` 与 `.cursor/implementation-steps.md`。
