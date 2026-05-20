# Auth API（Go 单体后端）

注册 / 登录 / 审核 / 凭证签发（Poseidon + Issuer 签名）/ nonce / 链上监听。

## 依赖下载

在 `auth-service` 目录下执行（任选其一）：

```bash
# 国内推荐
export GOPROXY=https://goproxy.cn,direct
export GOTOOLCHAIN=local

go mod download
go mod tidy
```

或使用根目录脚本：

```bash
npm run auth:install
```

## 配置

```bash
cp .env.example .env
# 编辑 MYSQL_DSN、MYSQL_PASSWORD 等
```

## 启动

```bash
# 表结构（库已存在时）
cd .. && npm run db:migrate

# 启动（读取 .env）
cd .. && npm run auth:dev
# 或
go run ./cmd/server
```

默认端口 **8080**。

## 直接依赖说明

| 模块 | 用途 |
|------|------|
| `gin-gonic/gin` | HTTP 路由 |
| `go-sql-driver/mysql` | MySQL |
| `golang-jwt/jwt` | JWT |
| `golang.org/x/crypto` | bcrypt |
| `iden3/go-iden3-crypto` | Poseidon 凭证哈希 |
| `ethereum/go-ethereum` | Issuer 私钥签名、链上事件 |

> 需要 **Go 1.21+**。若 `go-ethereum` 要求更高版本，可设置 `GOTOOLCHAIN=local` 避免自动下载新工具链，或将 `go.mod` 中 `go` 改为 `1.22`。
