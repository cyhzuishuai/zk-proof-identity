# 用户交互流程文档

> 基于 [system-architecture.md](./system-architecture.md) 的注册、链下证明生成、链上验证全流程说明。  
> 含三种部署形态对比及后端必要性分析。

---

## 1. 参与角色与数据边界

| 角色 | 职责 | 可见/持有数据 | 禁止持有 |
|------|------|---------------|----------|
| 用户（人） | 输入密码等、保管本地秘密 | 口令（可选）、本地 `secret`/`salt` | — |
| 用户端 Client | 派生秘密、算承诺、生成 proof | `secret`, `salt`, `commitment`, proof | 不得上传 secret/salt |
| 链下 Prover | witness + Groth16 proof | 同上（本地计算） | 私有输入不出网 |
| 智能合约 | 存承诺、验 proof、防重放 | `commitments[address]`, `usedNonces` | 明文身份秘密 |
| 后端（可选） | 接口、nonce、日志 | 地址、nonce、认证结果元数据 | secret、salt、proof 私钥材料 |
| 前端（可选） | UI + 调钱包 + 调本地 zk | 与 Client 相同 | 不承担长期安全存储 |

**核心原则**：身份合法性由「用户知道能算出链上 commitment 的 (secret, salt)」证明，而非由服务端比对明文密码。

---

## 2. 注册流程（用户视角）

### 2.1 流程说明

1. 用户在界面输入注册信息（如密码、用户名等，仅用于本地派生，不上链明文）。
2. 用户端在**本地**生成或派生 `secret`，随机生成 `salt`。
3. 本地计算 `commitment = Poseidon(secret, salt)`。
4. 用户通过钱包签署交易，调用链上 `register(commitment)`。
5. 合约保存 `commitments[msg.sender] = commitment`，发出 `Registered` 事件。
6. 用户端将 `secret`、`salt` 存入本地（IndexedDB / localStorage / 加密文件），**永不发送给服务器或合约**。

### 2.2 注册时序图

```mermaid
sequenceDiagram
    actor U as 用户
    participant FE as 前端/客户端
    participant W as 钱包
    participant SC as IdentityAuth 合约

    U->>FE: 输入注册信息（如密码）
    FE->>FE: 派生 secret，生成 salt
    FE->>FE: commitment = Poseidon(secret, salt)
    Note over FE: secret、salt 仅留在本地
    FE->>W: 请求签名 register(commitment)
    W->>SC: register(commitment)
    SC->>SC: commitments[msg.sender] = commitment
    SC-->>FE: Registered 事件
    FE->>FE: 本地保存 secret、salt（加密）
    FE-->>U: 注册成功
```

### 2.3 注册数据流

```mermaid
flowchart LR
    subgraph 本地仅用户可见
        P[注册口令/输入]
        S[secret]
        R[salt]
        P --> S
        S --> H[Poseidon]
        R --> H
        H --> C[commitment]
    end

    subgraph 链上公开
        C -->|交易| CHAIN[(commitments 映射)]
    end

    S -.->|禁止| X1[服务端]
    R -.->|禁止| X1
    S -.->|禁止| X2[智能合约]
    R -.->|禁止| X2
```

---

## 3. 认证流程（用户视角）

### 3.1 流程说明

1. 用户发起登录/认证。
2. 系统提供本次会话唯一的 `nonce`（来源见 §5：合约、前端随机或后端下发）。
3. 用户端从本地读取 `secret`、`salt`，从链上或缓存读取 `commitment`。
4. 本地计算 `sessionHash = Poseidon(commitment, nonce)`。
5. 链下生成 witness，调用 SnarkJS 生成 Groth16 `proof` 与 `publicSignals`（含 `commitment`、`sessionHash`）。
6. 用户通过钱包提交 `authenticate(proof, publicSignals, nonceHash)`。
7. 合约检查：已注册、nonce 未使用、commitment 一致、Verifier 通过。
8. 标记 nonce 已使用，返回成功并触发 `Authenticated` 事件。

### 3.2 认证时序图（标准：链上验证）

```mermaid
sequenceDiagram
    actor U as 用户
    participant FE as 前端/客户端
    participant SC as IdentityAuth
    participant V as Verifier

    U->>FE: 发起登录
    FE->>SC: 读取 commitment / 或请求 nonce
    SC-->>FE: nonce（或 FE 本地生成后合约校验哈希）
    FE->>FE: 读取本地 secret、salt
    FE->>FE: sessionHash = Poseidon(commitment, nonce)
    FE->>FE: 生成 witness + Groth16 proof
    Note over FE: 链下 Prover，私有输入不出网
    FE->>SC: authenticate(proof, publicSignals, nonceHash)
    SC->>SC: 检查注册、nonce 未使用、commitment 匹配
    SC->>V: verifyProof(...)
    V-->>SC: true / false
    alt 验证通过
        SC->>SC: usedNonces[nonceHash] = true
        SC-->>FE: Authenticated
        FE-->>U: 登录成功
    else 失败
        SC-->>FE: AuthenticationFailed / revert
        FE-->>U: 认证失败
    end
```

### 3.3 链下生成 → 链上验证 总览

```mermaid
flowchart TB
    subgraph 链下_用户端
        A[获取 nonce] --> B[读取 secret, salt]
        B --> C[计算 sessionHash]
        C --> D[生成 witness]
        D --> E[SnarkJS 生成 proof]
    end

    subgraph 链上_智能合约
        F[authenticate 入口] --> G{已注册?}
        G -->|否| FAIL[失败]
        G -->|是| H{nonce 未使用?}
        H -->|否| FAIL
        H -->|是| I{commitment 一致?}
        I -->|否| FAIL
        I -->|是| J[Verifier.verifyProof]
        J -->|失败| FAIL
        J -->|成功| K[标记 nonce 已使用]
        K --> OK[认证成功]
    end

    E -->|proof + publicSignals| F
```

---

## 4. 后端的作用与是否有必要

### 4.1 架构中的定位

根据架构文档 §3.4、§13：

- 后端**不是**唯一可信认证方；**链上 Verifier + IdentityAuth** 才是认证结果的权威来源。
- 后端**不得**保存 `secret`、`salt`。
- 后端属于**可选**模块，用于辅助管理与论文实验，非 MVP 必需。

### 4.2 后端可以做什么

| 能力 | 说明 | 是否必需 |
|------|------|----------|
| 发放 nonce / challenge | 统一生成随机 nonce，写入 DB 并设过期时间 | 否，可由合约 `requestNonce()` 或客户端+链上校验替代 |
| 注册元数据 | 记录「某钱包地址已于某时注册」、用户名展示（非秘密） | 否，链上事件已可索引 |
| 转发链上结果 | 监听 `Authenticated` 事件，生成会话 Token（演示用） | 否，纯链上 DApp 不需要 |
| 实验与日志 | 记录 proof 生成耗时、认证次数、失败原因（脱敏） | 否，脚本 + 前端控制台即可 |
| REST API 给前端 | 统一 CORS、聚合查询、管理后台 | 否，MVP 可用 Hardhat 脚本 + 简单前端直连链 |

### 4.3 后端不应该做什么

- 保存或校验用户明文密码作为权威凭证（与零知识身份模型冲突）。
- 代替链上执行 `verifyProof` 并声称「已登录」而无链上证据（会降低「公开可验证」论文卖点）。
- 接收 `secret`、`salt` 或完整 witness。
- 成为唯一 nonce 来源却不写入合约防重放表（仍须链上 `usedNonces`）。

### 4.4 三种架构对比

```mermaid
flowchart TB
    subgraph A[MVP 无后端]
        U1[用户] --> C1[脚本/极简前端]
        C1 --> Z1[链下 proof]
        C1 --> CH1[链上合约]
    end

    subgraph B[推荐论文原型]
        U2[用户] --> F2[前端]
        F2 --> Z2[链下 proof]
        F2 --> CH2[链上合约]
        F2 -.可选.-> B2[后端: nonce + 日志]
        B2 --> CH2
    end

    subgraph C[不推荐]
        U3[用户] --> S3[中心化服务端验密]
        S3 --> X[无 zk 链上验证]
    end
```

| 形态 | 适用场景 | 后端 |
|------|----------|------|
| A. 脚本 + Hardhat | 论文核心实验、Gas/性能测试 | **不需要** |
| B. 前端 + 链 + 轻量后端 | 答辩演示、多用户 nonce 管理、实验大盘 | **可选，建议轻量** |
| C. 传统账号密码中心库 | 与本课题目标不符 | 不应采用 |

### 4.5 结论：有没有必要加后端？

> **当前实现**：已采用无后端方案。`IdentityAuth.requestNonce()` 在链上发放挑战值，见仓库 `README.md` 与 `npm run demo`。

| 目标 | 建议 |
|------|------|
| 完成 MVP / 论文第四章实现与测试 | **不必要**。`register-and-auth.ts` + Hardhat 测试 + 可选极简前端即可。 |
| 答辩 Demo、多浏览器会话、统一 challenge | **可选**。Go 后端提供 `GET /auth/challenge`，仍须用户链上 `authenticate` 才算成功。 |
| 生产级账号体系、短信、身份证 | **超出范围**，架构明确不建议。 |

**推荐策略**：

1. 第一阶段：无后端，打通链下 proof + 链上验证 + 防重放测试。  
2. 第二阶段：加前端，nonce 由合约 `requestNonce()` 或前端生成后链上校验 `nonceHash`。  
3. 第三阶段：若需要实验统计或统一 challenge 服务，再加轻量 Go 后端，且认证成功仍以链上事件为准。

---

## 5. Nonce 的三种来源（与交互的关系）

```mermaid
flowchart TD
    N[需要唯一 nonce] --> O1[合约生成]
    N --> O2[后端生成]
    N --> O3[客户端生成 + 链上登记哈希]

    O1 --> V[用户用 nonce 生成 proof]
    O2 --> V
    O3 --> V
    V --> AUTH[链上 authenticate]
    AUTH --> USED[usedNonces 防重放]
```

无论 nonce 谁生成，都必须：

1. 进入电路：`sessionHash = Poseidon(commitment, nonce)`。  
2. 链上记录已使用的 `nonceHash`，防止同一 proof 二次提交。

---

## 6. 含可选后端的完整交互（形态 B）

```mermaid
sequenceDiagram
    actor U as 用户
    participant FE as 前端
    participant BE as 后端可选
    participant SC as 智能合约

    Note over U,SC: 注册：与 §2 相同，可不经过后端
    U->>FE: 注册
    FE->>SC: register(commitment)

    Note over U,SC: 认证
    U->>FE: 登录
    FE->>BE: GET /auth/challenge?address=0x...
    BE-->>FE: nonce, expireAt
    FE->>FE: 链下生成 proof
    FE->>SC: authenticate(...)
    SC-->>FE: 链上结果
    FE->>BE: POST /auth/log 仅上报结果与耗时
    BE-->>FE: 可选：会话 Token 演示用
    FE-->>U: 展示成功
```

说明：`POST /auth/log` 只传地址、txHash、耗时、成功与否，不传 secret/salt/proof 私有输入。

---

## 7. 异常与用户可见结果

| 场景 | 用户侧表现 | 系统行为 |
|------|------------|----------|
| 未注册就登录 | 「请先注册」 | 合约 revert：未注册 |
| 本地 secret 错误 | 「凭证错误」 | Verifier 失败 |
| 重复使用同一 nonce | 「会话已失效，请重新登录」 | `usedNonces` 已 true |
| 截获旧 proof 重放 | 同上 | sessionHash 与新 nonce 不匹配或 nonce 已用 |
| 篡改 publicSignals | 「验证失败」 | commitment 不一致或 Verifier 失败 |
| 钱包拒绝签名 | 「已取消」 | 无链上交易 |

---

## 8. 与实现步骤的衔接

- 开发任务拆解见 [implementation-steps.md](./implementation-steps.md)。  
- 建议交互实现顺序：**注册（链上）→ 链下 proof → 认证（链上）→ 重放失败用例 → 再考虑前端/后端**。

---

## 9. 一页纸流程（答辩用）

```text
【注册】
  用户输入 → 本地 secret + salt → Poseidon → commitment
  → 钱包 register(commitment) → 链上仅存 commitment

【登录】
  获取 nonce → 本地 secret + salt + nonce → witness → zk proof
  → 钱包 authenticate(proof, publicSignals) → Verifier 链上验证
  → nonce 作废 → 成功

【后端】
  MVP 可不要；需要统一 challenge / 实验日志时可加，不做信任根。
```
