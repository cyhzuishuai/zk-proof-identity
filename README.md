# 基于 zk-SNARKs 的链上身份认证

链下签发凭证 → 本地 Groth16 证明 → 链上 `CredentialVerifier` 验证。

## 服务划分

| 服务 | 目录 | 端口 | 职责 |
|------|------|------|------|
| **Auth API（Go）** | `auth-service/` | 8080 | 注册/登录、审核、**凭证签发**、nonce、链上监听 |
| 签发中心 | `frontend-issuer/` | 5173 | 提交身份材料、模拟审核 |
| 验证门户 | `frontend/` | 5174 | 导入凭证包、链上 zk 验证 |

## 快速启动

```bash
# 1. 配置 MySQL（本地，不用 Docker）
cp auth-service/.env.example auth-service/.env
# 编辑 MYSQL_PASSWORD 等

# 2. 建表（库已存在时）
npm run db:migrate

# 3. Go 依赖（首次）
npm run auth:install

# 4. 启动后端
npm run auth:dev                 # :8080

# 5. 双前端（各开终端）
npm run issuer:dev               # :5173
npm run verify:dev               # :5174
```

链上验证还需：`npx hardhat node` + `npm run deploy:local`，并将 `auth-service/.env` 中 `SKIP_CHAIN_LISTENER=false`。

## 主要命令

| 命令 | 说明 |
|------|------|
| `npm run auth:dev` | Go 后端 (:8080) |
| `npm run auth:install` | `go mod download && go mod tidy` |
| `npm run db:migrate` | 执行 MySQL 表迁移 |
| `npm run issuer:dev` | 签发前端 (:5173) |
| `npm run verify:dev` | 验证前端 (:5174) |
| `npm run deploy:local` | 部署 v2 合约到 localhost |
| `npm run fund -- 0x地址` | Hardhat #0 向地址转 **1 ETH**（需 `hardhat node`） |

## 端到端流程

1. **5173** 注册 → 提交年龄材料 → 审核通过 → 下载凭证包  
2. **5174** 导入凭证包 + 密码 → 连接钱包链上验证
