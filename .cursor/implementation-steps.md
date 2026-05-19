# 实现步骤流程文档

> 依据 [system-architecture.md](./system-architecture.md) 梳理的开发任务与执行顺序。  
> 目标：完成论文实验原型（链下生成证明 + 链上验证证明），支撑「协议实现」与「测试分析」章节。

---

## 一、任务总览

| 阶段 | 模块 | 优先级 | 说明 |
|------|------|--------|------|
| P0 | 零知识电路 | 必须 | `identity_auth.circom` + Poseidon 约束 |
| P0 | 可信设置与证明工具链 | 必须 | SnarkJS 编译、setup、生成/验证 proof |
| P0 | 智能合约 | 必须 | `Verifier.sol`（导出）+ `IdentityAuth.sol` |
| P0 | 脚本与测试 | 必须 | 部署、注册、认证、防重放、性能统计 |
| P1 | 前端演示 | 可选 | React 页面串联注册/登录流程 |
| P2 | 后端辅助 | 可选 | nonce 发放、日志、实验统计，非可信中心 |

**MVP 完成标准**（架构文档 §18）：电路 + proof 脚本 + 本地验证 + Verifier + IdentityAuth + 注册/认证/重放失败 三类测试。

---

## 二、分阶段步骤

### 阶段 0：环境与项目骨架

| 步骤 | 任务 | 产出 | 验收标准 |
|------|------|------|----------|
| 0.1 | 初始化 Node 项目，安装 circom、snarkjs、hardhat、ethers 等依赖 | `package.json`、`hardhat.config.ts` | `npx hardhat compile` 可运行 |
| 0.2 | 按架构文档创建目录结构 | `circuits/`、`build/`、`zkey/`、`contracts/`、`scripts/`、`test/` | 目录与架构 §5 一致 |
| 0.3 | 准备 Powers of Tau（或复用已有 `pot12_final.ptau`） | ptau 文件路径配置 | setup 脚本可引用 |

---

### 阶段 1：零知识电路（P0）

| 步骤 | 任务 | 产出 | 验收标准 |
|------|------|------|----------|
| 1.1 | 编写 `circuits/identity_auth.circom` | 电路源文件 | 含 Poseidon(secret, salt) === commitment |
| 1.2 | 实现 session 绑定约束 | 同上 | `sessionHash = Poseidon(commitment, nonce)` 且 **nonce 进入电路约束** |
| 1.3 | 明确 public / private 输入 | `input.example.json` | public: `commitment`, `sessionHash`；private: `secret`, `salt`, `nonce` |
| 1.4 | 固定测试向量验证 Poseidon | 单元测试或脚本 | 相同输入得到稳定 commitment / sessionHash |

**注意**：若 nonce 仅出现在合约参数而未进入电路，无法真正防重放（架构 §8.3、§10）。

---

### 阶段 2：电路编译与可信设置（P0）

| 步骤 | 任务 | 产出 | 验收标准 |
|------|------|------|----------|
| 2.1 | 实现 `scripts/compile-circuit.ts` | `build/identity_auth.r1cs`、`build/identity_auth.wasm` | 编译无错误 |
| 2.2 | 实现 `scripts/setup-groth16.ts` | `zkey/identity_auth_final.zkey`、`zkey/verification_key.json` | Groth16 trusted setup 完成 |
| 2.3 | 实现 `scripts/generate-proof.ts` | proof + publicSignals JSON | 本地 `snarkjs groth16 verify` 通过 |
| 2.4 | 实现 `scripts/export-verifier.ts` | `contracts/Verifier.sol` | **由 SnarkJS 自动生成，不手写** |

---

### 阶段 3：智能合约（P0）

| 步骤 | 任务 | 产出 | 验收标准 |
|------|------|------|----------|
| 3.1 | 确认 `Verifier.sol` 与当前 vk 一致 | 自动导出合约 | `verifyProof` 接口与 SnarkJS 导出一致 |
| 3.2 | 编写 `contracts/IdentityAuth.sol` | 业务合约 | 含 `register`、`authenticate`、事件、状态变量 |
| 3.3 | 实现 `register(uint256 commitment)` | 注册逻辑 | `msg.sender => commitment`，不存 secret/salt |
| 3.4 | 实现 `authenticate(...)` | 认证逻辑 | 校验注册、nonce 未使用、commitment 一致、调用 Verifier |
| 3.5 | 认证成功后标记 `usedNonces[nonceHash] = true` | 防重放 | 同一 nonce 第二次认证 revert |
| 3.6 | 实现 `scripts/deploy.ts` | 部署地址记录 | Verifier → IdentityAuth 注入 verifier 地址 |

**IdentityAuth 核心检查顺序**（架构 §9.2）：

1. 用户已注册  
2. nonce 未使用  
3. publicSignals 中 commitment 与链上一致  
4. Verifier.verifyProof 通过  
5. 标记 nonce 已使用并 emit 事件  

---

### 阶段 4：端到端脚本与测试（P0）

| 步骤 | 任务 | 产出 | 验收标准 |
|------|------|------|----------|
| 4.1 | `scripts/register-and-auth.ts` | 完整演示脚本 | 注册 → 取 nonce → 生成 proof → 链上认证成功 |
| 4.2 | `test/identity-auth.contract.test.ts` | 功能测试 | 注册、正确 proof、错误 secret/salt、未注册用户 |
| 4.3 | `test/replay-attack.test.ts` | 安全测试 | 旧 proof 复用失败、已用 nonce 失败、篡改 proof/publicSignals 失败 |
| 4.4 | `test/proof.test.ts` 或性能脚本 | 性能数据 | witness 时间、proof 时间、proof 大小、验证 Gas |

---

### 阶段 5：性能与论文材料（P0）

| 步骤 | 任务 | 产出 | 验收标准 |
|------|------|------|----------|
| 5.1 | 统计并记录性能指标 | `docs/experiments.md` 或表格 | 架构 §12.3 所列 7 项指标均有数据 |
| 5.2 | 编写协议说明 | `docs/protocol-design.md` | 与电路、合约变量命名一致（架构 §16） |
| 5.3 | 编写实现说明 | `docs/implementation.md` | 对应部署与运行步骤 |

---

### 阶段 6：前端演示（P1，可选）

| 步骤 | 任务 | 产出 | 验收标准 |
|------|------|------|----------|
| 6.1 | 初始化 `frontend/`（React + Vite + TS） | 项目骨架 | ✅ `npm run frontend:dev` |
| 6.2 | `src/zk/` 封装 witness + proof 生成 | 调用 wasm + zkey | ✅ SnarkJS `fullProve` |
| 6.3 | `src/web3/` 连接钱包与合约 | ethers | ✅ MetaMask + Hardhat |
| 6.4 | 注册页：输入 → 本地算 commitment → 调合约 register | 页面流程 | ✅ `/register` |
| 6.5 | 登录页：获取 nonce → 本地 proof → 提交 authenticate | 页面流程 | ✅ `/login` |

---

### 阶段 7：后端辅助（P2，可选）

| 步骤 | 任务 | 产出 | 验收标准 |
|------|------|------|----------|
| 7.1 | 评估是否需要后端（见 [user-interaction-flow.md](./user-interaction-flow.md) §4） | 决策记录 | MVP 可跳过 |
| 7.2 | 若实现：`POST /register` 仅记录「某地址已注册」元数据 | Go API | **不存 secret/salt** |
| 7.3 | 若实现：`GET /challenge` 或 `POST /login/challenge` 返回 nonce | nonce 服务 | 前端/脚本用 nonce 生成 proof |
| 7.4 | 认证日志与实验统计接口 | SQLite/PostgreSQL 可选 | 供论文性能章节引用 |

---

## 三、推荐执行顺序（与架构 §17 对齐）

```text
1.  最小 Circom 电路 + Poseidon 固定输入测试
2.  编译电路 → r1cs / wasm
3.  Groth16 trusted setup → zkey / vk
4.  本地 generate proof + snarkjs verify
5.  export Verifier.sol
6.  IdentityAuth.sol + Hardhat 单元测试
7.  deploy 脚本
8.  register 流程打通
9.  authenticate + nonce 防重放
10. 安全测试 + Gas/耗时统计
11. （可选）前端
12. （可选）后端
13. 整理论文实验章节
```

---

## 四、依赖关系图

```mermaid
flowchart TD
    A[阶段0 环境] --> B[阶段1 电路]
    B --> C[阶段2 编译与Setup]
    C --> D[阶段3 合约]
    C --> E[阶段4 脚本测试]
    D --> E
    E --> F[阶段5 性能与文档]
    F --> G[阶段6 前端可选]
    F --> H[阶段7 后端可选]
    G --> I[端到端演示]
    H --> I
    E --> I[MVP 可交付]
```

---

## 五、风险与检查清单

开发过程中每完成一阶段应核对：

- [ ] `secret`、`salt` 从未写入合约、数据库或日志  
- [ ] 证明生成仅在链下/本地，未放入 Solidity  
- [ ] 电路使用 Poseidon，非 SHA-256  
- [ ] `nonce` 参与 `sessionHash` 电路约束  
- [ ] `Verifier.sol` 来自 SnarkJS 导出，未手改  
- [ ] publicSignals 中 commitment 与链上 `commitments[msg.sender]` 一致才通过  
- [ ] 重复提交同一 proof / nonce 必须失败  
- [ ] 变量命名与论文公式对应（s→secret, r→salt, C→commitment）

---

## 六、交付物对照（架构 §19）

| # | 交付物 | 对应阶段 |
|---|--------|----------|
| 1 | 电路文件 | 阶段 1 |
| 2 | 证明生成脚本 | 阶段 2 |
| 3 | zkey / vk | 阶段 2 |
| 4 | Verifier.sol | 阶段 2–3 |
| 5 | IdentityAuth.sol | 阶段 3 |
| 6 | deploy 脚本 | 阶段 3 |
| 7 | 注册与认证测试 | 阶段 4 |
| 8 | 性能测试结果 | 阶段 5 |
| 9 | 架构与流程文档 | `.cursor/` |
| 10 | 论文设计/实现章节 | 阶段 5 整理 |

---

## 七、当前仓库状态（2026-05）

- **已完成（MVP P0 + 前端 P1）**：电路、SnarkJS 工具链、合约、测试、文档、`frontend/`（注册/登录 + 浏览器内 proof）
- **可选未做**：`backend/`（阶段 7）

**本地验证**：`npm run circuit:all && npm run compile && npm test && npm run demo`
