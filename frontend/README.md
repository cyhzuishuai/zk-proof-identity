# 验证门户 (:5174)

```bash
# 根目录
npm run circuit:all && npm run compile && npm run deploy:local
npm run verify:sync && npm run verify:dev
```

需 **Auth API**（nonce）与本地 Hardhat 链；凭证从签发中心 (:5173) 导出 JSON 后在本站导入。
