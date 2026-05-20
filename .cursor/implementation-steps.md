# 实现步骤（v3 — 手机号账户 + Go 审核 + zk 链上认证）

> 依据 [.cursor/zk_identity_architecture.md](./zk_identity_architecture.md) v3。

## 一、架构对照

| 模块 | 架构章节 | 本仓库路径 | 状态 |
|------|----------|------------|------|
| 共享 KDF / 凭证 | §4、§7 | `shared/` | ✅ |
| 用户 / 审核 API | §7、§9、§17 | `auth-service/`（Go + MySQL） | ✅ |
| Issuer / 链监听 | §7.5、§8 | `issuer-service/`（Node，内网 :3001） | Issuer 签名 ✅ |
| zk 证明 | §5 | `circuits/`、`scripts/` | 年龄电路 ✅ |
| 链上验证 | §6 | `contracts/` | ✅ |
| 前端 DApp | §16 | `frontend-issuer/` (:5173) + `frontend/` (:5174) | 签发/验证分离 ✅ |

**双后端分工**

```text
Frontend ──JWT──> Auth API (Go:8080, MySQL) ──internal──> Issuer API (Node:3001)
Frontend ──wallet──> CredentialVerifier (链上)
Issuer API ──listen──> CredentialVerified → DB
```

---

## 二、分阶段步骤

### 阶段 0：共享层（密码 → secret）

| 步骤 | 任务 | 产出 | 验收 |
|------|------|------|------|
| 0.1 | `deriveSecret(phone, password)` | `shared/secret-kdf.ts` | 与 Go 侧单测向量一致 |
| 0.2 | 导出 `computeUserCommitment` 复用 | 注册页调用 | 同 phone+password 恒得同一 commitment |
| 0.3 | 文档 | 架构 §4.5.2 | — |

**KDF 约定**：`secret = BigInt(SHA256(phone + "\0" + password)) mod FIELD_MODULUS`（31 字节有效域）。

---

### 阶段 1：Go Auth Service + MySQL（P0）

| 步骤 | 任务 | 产出 | 验收 |
|------|------|------|------|
| 1.1 | 脚手架 | `auth-service/cmd/server`、`go.mod` | `go run` 启动 |
| 1.2 | MySQL 迁移 | `migrations/001_init.sql` | users / identity_applications / credentials |
| 1.3 | 注册 / 登录 | `POST /api/v1/auth/register|login` | bcrypt + JWT |
| 1.4 | JWT 中间件 | `GET /api/v1/auth/me` | 401 未登录 |
| 1.5 | 提交申请 | `POST /api/v1/applications` | 写入 PENDING |
| 1.6 | 模拟审核 | goroutine + sleep + 规则 | 年龄 birthDate 校验 |
| 1.7 | Issuer 客户端 | `internal/service/issuer_client.go` | 调 Node internal issue |
| 1.8 | 轮询接口 | `GET /api/v1/applications/:id` | 返回 status + credential |

**环境变量**

```text
MYSQL_DSN=...
JWT_SECRET=...
ISSUER_BASE_URL=http://127.0.0.1:3001
INTERNAL_TOKEN=...
REVIEW_DELAY_MS=2500
```

**审核规则 MVP**

| 类型 | 通过条件 |
|------|----------|
| AGE_OVER_18 | `birthDate <= adultThresholdDate()` |
| STUDENT_IDENTITY | studentId 非空，enrollmentYear ∈ [2000, 今年] |
| DRIVING_LICENSE | licenseStatus=VALID，licenseClass ∈ {C1,C2,B1,B2} |

---

### 阶段 2：Issuer API 改造（P0）

| 步骤 | 任务 | 产出 | 验收 |
|------|------|------|------|
| 2.1 | 内部签发路由 | `POST /internal/credentials/issue` | X-Internal-Token 校验 |
| 2.2 | 按类型分发 | age / student / driving issue 函数 | 年龄先通 |
| 2.3 | 去掉公网 `/api/register` 随机 secret | 废弃或 410 | 注册走 Auth API |
| 2.4 | user_id 关联 | credentials 写 user_commitment | 与 Auth 表一致 |

---

### 阶段 3：前端账户与材料提交（P0）

| 步骤 | 任务 | 产出 | 验收 |
|------|------|------|------|
| 3.1 | API 客户端 + AuthContext | `frontend/src/api/`、`auth/` | token 持久化 |
| 3.2 | RegisterPage / LoginPage | `/register`、`/login` | E2E 注册登录 |
| 3.3 | ApplyCredentialPage | `/apply` 三 Tab 表单 | 字段对齐架构 §7.3 |
| 3.4 | ApplicationStatusPage | `/apply/:id` | **Spinner** + 1.5s 轮询 |
| 3.5 | 凭证存储 | `localStorage` 按类型存 credential | 刷新后仍在 |
| 3.6 | 路由守卫 | PrivateRoute | 未登录跳 login |
| 3.7 | Layout 导航 | 登录态显示申请/认证入口 | — |

**转圈 UX**

```text
提交 → navigate(/apply/:id)
PENDING → 全页 Spinner +「管理员正在审核…」
APPROVED → 停止轮询，展示凭证有效期，按钮「去链上认证」
REJECTED → 展示原因，「重新申请」
```

---

### 阶段 4：链上认证联调（P0，已有基础）

| 步骤 | 任务 | 产出 | 验收 |
|------|------|------|------|
| 4.1 | AgeVerifyPage 改造 | 从 localStorage 读 credential | 不再手填 birthDate |
| 4.2 | 登录后 deriveSecret | 用 session 中 phone + 提示输入密码 或 secure 缓存 | proof 成功 |
| 4.3 | challenge 代理（可选） | Auth 转发或前端直连 Issuer | nonce 正常 |
| 4.4 | 端到端脚本更新 | `scripts/test-age-credential.ts` | 可保留链上部分 |
| 4.5 | `npm run test:age-flow` | 全部通过并 exit 0 | ✅ 已有 |

---

### 阶段 5：学生 / 驾驶扩展（P2）

| 步骤 | 任务 |
|------|------|
| 5.1 | `student_identity.circom`、`driving_license.circom` |
| 5.2 | Issuer 签发 student / driving subject |
| 5.3 | 前端 `/student`、`/driving` 认证页 |
| 5.4 | Auth 审核规则细化 |

---

## 三、推荐执行顺序

```text
0. shared/secret-kdf.ts + Go 单测向量对齐
1. auth-service 骨架 + MySQL 表 + register/login
2. applications 提交 + 模拟审核 + 调 Issuer 签发（年龄）
3. frontend 注册/登录/申请/转圈页
4. AgeVerifyPage 接 localStorage credential
5. demo 全链路人工走通
6. （P2）学生/驾驶
```

---

## 四、检查清单

- [ ] 手机号唯一；密码 bcrypt；**不存 secret 明文**
- [ ] userCommitment 由客户端计算，服务端只存索引
- [ ] 审核通过后 **删除** subject_payload 明文
- [ ] 三类材料表单字段与 Issuer subject 结构一致
- [ ] 转圈页在 PENDING 时持续轮询，终态停止
- [ ] Issuer internal 接口不对公网暴露
- [ ] nullifier / nonce 链上逻辑不变
- [ ] `Verifier.sol` 仍由 snarkjs 导出

---

## 五、当前进度

| 阶段 | 状态 |
|------|------|
| zk 电路 + 合约 + 年龄 E2E 脚本 | ✅ |
| Node Issuer 年龄签发 | ✅ |
| 前端 `/age` 链上认证页 | ✅（验证门户 :5174） |
| shared secret-kdf | ✅ |
| auth-service Go + MySQL | ✅（代码就绪，需 MySQL） |
| 前端注册/登录/申请/转圈 | ✅（签发端 :5173） |
| Issuer internal API | ✅ |
| 学生/驾驶 | ⬜ |

---

## 六、本地开发命令（目标态）

```bash
# 本地 MySQL（见 auth-service/.env.example）
cp auth-service/.env.example auth-service/.env
npm run db:init

# Auth API
npm run auth:dev

# Issuer API
npm run issuer-api:dev

# 签发端 :5173
npm run issuer:dev

# 验证端 :5174
npm run verify:dev

# Auth API :8080
npm run db:init && npm run auth:dev

# 链 + 电路
npm run circuit:all && npm run compile && npm run deploy:local
npm run test:age-flow
```

**端口规划**：签发 `5173` · 验证 `5174` · Auth API `8080` · Issuer API `3001` · Hardhat `8545`
