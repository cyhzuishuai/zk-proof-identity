# 基于 zk-SNARKs 的轻量化身份认证协议系统架构文档

> 本文档用于放置在项目 `.cursor/` 目录中，作为 Cursor 理解项目架构、实现边界、代码生成规范和论文工程目标的上下文说明。  
> 项目名称：基于 zk-SNARKs 的轻量化身份认证协议设计与实现  
> 推荐实现模式：链下生成证明 + 链上验证证明

---

## 1. 项目总体目标

本项目旨在设计并实现一种基于 zk-SNARKs 的轻量化身份认证协议。该协议的核心目标是在不暴露用户原始身份秘密的前提下，完成对用户身份合法性的验证。

传统身份认证系统通常要求用户向服务端提交密码、验证码、身份证号、生物特征或其他身份凭证，服务端再根据数据库中保存的信息进行比对验证。这种模式虽然实现简单，但存在用户隐私暴露、中心化凭证泄露、数据库攻击风险高等问题。

本项目采用零知识证明技术，使用户能够证明自己掌握合法身份秘密，而无需直接提交该秘密。系统只保存身份承诺值，不保存用户的原始身份秘密。认证时，用户在链下生成 zk-SNARKs 证明，链上智能合约或服务端验证该证明是否有效。

项目重点不是实现一个完整商业级登录系统，而是完成一个面向论文和实验验证的原型系统，证明该方案在隐私保护、安全性和轻量化方面具有可行性。

---

## 2. 核心设计思想

本系统采用“链下生成证明 + 链上验证证明”的架构。

用户的身份秘密、随机盐值和证明生成过程均在链下完成，避免敏感数据上链。智能合约只保存身份承诺值，并负责调用 Verifier 合约验证用户提交的 zk-SNARKs 证明。

该设计具有以下特点：

1. 用户身份秘密不上传服务端，也不上链。
2. 链上只保存身份承诺值，不保存明文身份信息。
3. 证明生成在链下完成，避免链上高成本计算。
4. 证明验证在链上完成，保证认证结果公开可验证。
5. 通过 Nonce 或 Challenge 机制防止重放攻击。
6. 适合作为论文“协议设计与实现”的工程原型。

---

## 3. 系统角色划分

### 3.1 用户端 Client

用户端是协议中的证明者，负责生成身份秘密、随机盐值、身份承诺值和 zk-SNARKs 证明。

用户端主要职责包括：

- 接收用户注册信息。
- 生成身份秘密 `secret`。
- 生成随机盐值 `salt`。
- 计算身份承诺值 `commitment`。
- 在登录认证时接收服务端或合约生成的 `nonce`。
- 根据私有输入生成 witness。
- 调用证明生成工具生成 zk-SNARKs proof。
- 将 proof 和 publicSignals 提交给链上合约或服务端验证接口。

用户端不得将 `secret` 和 `salt` 明文提交给服务端或智能合约。

### 3.2 链下证明生成模块 Prover

链下证明生成模块负责根据电路、证明密钥和用户输入生成 zk-SNARKs 证明。

该模块主要职责包括：

- 根据电路输入生成 witness。
- 调用 SnarkJS 生成 Groth16 proof。
- 输出 proof 和 publicSignals。
- 保证私有输入只在本地参与计算，不参与网络传输。
- 为前端或脚本提供统一的证明生成函数。

推荐工具：

- Circom：编写零知识证明电路。
- SnarkJS：编译电路、生成 witness、执行 trusted setup、生成 proof、验证 proof。
- Poseidon Hash：作为电路友好的哈希函数。

### 3.3 智能合约模块 Contracts

智能合约模块是链上验证者，负责保存身份承诺值、管理认证状态并验证 zk-SNARKs 证明。

智能合约主要包括两个部分：

1. `Verifier.sol`  
   由 SnarkJS 根据验证密钥自动生成，用于验证 Groth16 proof。

2. `IdentityAuth.sol`  
   项目自定义身份认证合约，负责：
   - 注册身份承诺值。
   - 保存用户地址与身份承诺值的映射。
   - 生成或接收认证 nonce。
   - 调用 `Verifier.sol` 验证证明。
   - 记录认证结果或触发认证事件。

智能合约不得保存用户原始身份秘密、密码、身份证号、手机号、邮箱等敏感信息。

### 3.4 服务端 Backend，可选

本项目可以选择是否实现服务端。

如果实现服务端，服务端主要用于辅助管理用户注册、认证请求、日志记录和前端接口，不作为唯一可信认证方。

服务端主要职责包括：

- 提供注册接口。
- 提供登录挑战值 nonce。
- 保存用户注册状态。
- 转发或调用链上验证结果。
- 保存认证日志和测试结果。
- 为论文实验提供性能统计数据。

服务端不得保存用户的原始身份秘密和随机盐值。

### 3.5 前端 Frontend，可选

前端用于展示注册、登录、证明生成和链上验证流程。

前端主要职责包括：

- 用户输入注册信息。
- 触发身份承诺生成。
- 调用钱包或脚本将承诺值提交到智能合约。
- 获取认证 challenge。
- 调用本地证明生成逻辑。
- 提交 proof 到智能合约。
- 展示认证结果。

前端可以是简单实验页面，不要求复杂 UI。

---

## 4. 技术选型

### 4.1 零知识证明工具

推荐使用：

- Circom：用于编写电路。
- SnarkJS：用于编译电路、生成 witness、trusted setup、生成证明和导出 Solidity Verifier。
- Groth16：证明体积小，验证效率高，适合链上验证。
- Poseidon Hash：电路友好型哈希函数，约束数量低于 SHA-256。

### 4.2 区块链与智能合约

推荐使用：

- Solidity：编写链上身份认证合约。
- Hardhat：编译、测试、部署智能合约。
- 本地 Hardhat Network：用于本地实验。
- Sepolia 测试网：可选，用于展示链上部署能力。

### 4.3 前后端技术

可选技术栈：

- Frontend：React + TypeScript + Vite。
- Backend：Node.js / Express 或 Go。
- Web3 SDK：ethers.js 或 viem。
- Database：SQLite / PostgreSQL，可选。

论文实验原型可以简化实现，不强制要求完整数据库和复杂前端。

---

## 5. 推荐项目目录结构

```text
project-root/
├── .cursor/
│   └── system-architecture.md
│
├── circuits/
│   ├── identity_auth.circom
│   ├── input.example.json
│   └── README.md
│
├── zkey/
│   ├── identity_auth_0000.zkey
│   ├── identity_auth_final.zkey
│   └── verification_key.json
│
├── build/
│   ├── identity_auth.r1cs
│   ├── identity_auth.wasm
│   └── witness.wtns
│
├── contracts/
│   ├── Verifier.sol
│   └── IdentityAuth.sol
│
├── scripts/
│   ├── compile-circuit.ts
│   ├── setup-groth16.ts
│   ├── generate-proof.ts
│   ├── export-verifier.ts
│   ├── deploy.ts
│   └── register-and-auth.ts
│
├── test/
│   ├── identity-auth.contract.test.ts
│   ├── proof.test.ts
│   └── replay-attack.test.ts
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── zk/
│   │   └── web3/
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── routes/
│   │   ├── services/
│   │   └── models/
│   └── package.json
│
├── docs/
│   ├── protocol-design.md
│   ├── implementation.md
│   └── experiments.md
│
├── hardhat.config.ts
├── package.json
└── README.md
```

---

## 6. 核心数据模型

### 6.1 用户身份秘密

用户身份秘密是用户私有数据，不应上传服务端或链上。

```text
secret: 用户身份秘密，可以由密码、私钥或随机数派生
salt: 随机盐值，用于增强身份承诺的安全性
```

### 6.2 身份承诺值

身份承诺值由用户身份秘密和随机盐值计算得到。

论文公式：

```text
C = Hash(s || r)
```

工程变量：

```text
commitment = Poseidon(secret, salt)
```

其中：

- `secret` 对应论文中的 `s`。
- `salt` 对应论文中的 `r`。
- `commitment` 对应论文中的 `C`。

### 6.3 认证挑战值

认证挑战值用于防止重放攻击。

```text
nonce: 每次认证生成的随机挑战值
used: nonce 是否已被使用
expireTime: nonce 过期时间，可选
```

### 6.4 证明数据

证明数据由 SnarkJS 生成。

```text
proof: Groth16 证明对象
publicSignals: 公共输入数组
```

公共输入建议包括：

```text
commitment
nonce
sessionHash
```

私有输入建议包括：

```text
secret
salt
```

---

## 7. 协议流程

### 7.1 注册流程

注册阶段目标是生成身份承诺值并保存到链上或服务端。

流程如下：

1. 用户端生成身份秘密 `secret`。
2. 用户端生成随机盐值 `salt`。
3. 用户端计算身份承诺值 `commitment = Poseidon(secret, salt)`。
4. 用户端调用智能合约 `register(commitment)`。
5. 智能合约保存 `msg.sender => commitment`。
6. 注册完成。

注册阶段不得上传 `secret` 和 `salt`。

### 7.2 认证流程

认证阶段目标是证明用户知道能够生成链上承诺值的身份秘密。

流程如下：

1. 用户发起认证请求。
2. 系统生成或获取本次认证的 `nonce`。
3. 用户端准备电路输入：
   - 公共输入：`commitment`、`nonce`、`sessionHash`
   - 私有输入：`secret`、`salt`
4. 用户端生成 witness。
5. 用户端生成 zk-SNARKs proof。
6. 用户端提交 proof 和 publicSignals 到智能合约。
7. 智能合约调用 `Verifier.verifyProof(...)`。
8. 如果验证通过，则认证成功。
9. 合约记录 nonce 已使用，防止重放攻击。

---

## 8. 零知识证明电路设计

### 8.1 电路目标

电路需要证明用户知道一组私有输入 `(secret, salt)`，使其能够计算出公开的身份承诺值 `commitment`。

核心约束：

```text
Poseidon(secret, salt) === commitment
```

为了防止重放攻击，电路还需要绑定本次认证的 `nonce`：

```text
sessionHash = Poseidon(commitment, nonce)
```

`sessionHash` 应作为公共输入参与验证，从而保证 proof 与当前认证会话绑定。

### 8.2 输入设计

公共输入：

```text
commitment
sessionHash
```

私有输入：

```text
secret
salt
nonce
```

说明：

- `commitment` 是链上保存的身份承诺值。
- `sessionHash` 是由 `commitment` 和 `nonce` 计算得到的会话绑定值。
- `secret` 和 `salt` 只在用户端使用。
- `nonce` 可以由链下或链上生成，但必须参与电路约束。

### 8.3 电路约束

推荐电路约束：

```text
computedCommitment = Poseidon(secret, salt)
computedCommitment === commitment

computedSessionHash = Poseidon(commitment, nonce)
computedSessionHash === sessionHash
```

重要注意：如果 `nonce` 只是作为合约参数存在，但没有参与电路约束，那么 proof 实际上没有与本次认证会话绑定，无法真正抵抗重放攻击。

---

## 9. 智能合约设计

### 9.1 Verifier 合约

`Verifier.sol` 由 SnarkJS 自动生成，不手动修改。

该合约主要提供：

```solidity
function verifyProof(
    uint[2] memory a,
    uint[2][2] memory b,
    uint[2] memory c,
    uint[] memory input
) public view returns (bool);
```

具体参数格式以 SnarkJS 导出的 Solidity verifier 为准。

### 9.2 IdentityAuth 合约

`IdentityAuth.sol` 是业务合约，负责注册和认证。

推荐状态变量：

```solidity
mapping(address => uint256) public commitments;
mapping(bytes32 => bool) public usedNonces;
IVerifier public verifier;
```

推荐事件：

```solidity
event Registered(address indexed user, uint256 commitment);
event Authenticated(address indexed user, bytes32 indexed nonceHash);
event AuthenticationFailed(address indexed user, bytes32 indexed nonceHash);
```

推荐函数：

```solidity
function register(uint256 commitment) external;

function authenticate(
    uint[2] calldata a,
    uint[2][2] calldata b,
    uint[2] calldata c,
    uint[] calldata publicSignals,
    bytes32 nonceHash
) external returns (bool);
```

认证逻辑要求：

1. 检查用户是否已注册。
2. 检查 nonce 是否未使用。
3. 检查 publicSignals 中的 commitment 是否等于链上保存的 commitment。
4. 调用 verifier 验证 proof。
5. 验证成功后标记 nonce 已使用。
6. 返回认证结果。

---

## 10. 防重放攻击设计

防重放攻击是本项目必须实现的安全机制。

攻击场景：

攻击者截获用户某一次提交的 proof，并在后续认证中重复提交该 proof。

防护方式：

1. 每次认证使用唯一 `nonce`。
2. proof 必须与 `nonce` 绑定。
3. 合约或服务端记录已使用的 `nonce`。
4. 已使用的 `nonce` 不允许再次认证。
5. `nonce` 可以设置过期时间，可选。

重要实现要求：

如果电路没有把 `nonce` 纳入约束，攻击者仍然可能复用旧 proof。因此，nonce 不仅要出现在合约参数中，还必须参与电路计算。

推荐约束：

```text
sessionHash = Poseidon(commitment, nonce)
```

然后将 `sessionHash` 作为公共输入传入 verifier。

---

## 11. API 与脚本设计

### 11.1 电路编译脚本

脚本名称：

```text
scripts/compile-circuit.ts
```

职责：

- 编译 `.circom` 文件。
- 输出 `.r1cs`、`.wasm` 和符号文件。
- 将编译结果保存到 `build/` 目录。

### 11.2 可信设置脚本

脚本名称：

```text
scripts/setup-groth16.ts
```

职责：

- 执行 Powers of Tau 或使用已有 ptau 文件。
- 生成初始 zkey。
- 贡献随机数。
- 导出最终 zkey。
- 导出 verification key。

### 11.3 证明生成脚本

脚本名称：

```text
scripts/generate-proof.ts
```

职责：

- 读取用户输入。
- 调用 wasm 生成 witness。
- 调用 SnarkJS 生成 proof。
- 输出 proof 和 publicSignals。

### 11.4 Verifier 导出脚本

脚本名称：

```text
scripts/export-verifier.ts
```

职责：

- 根据 verification key 生成 Solidity Verifier。
- 输出到 `contracts/Verifier.sol`。

### 11.5 合约部署脚本

脚本名称：

```text
scripts/deploy.ts
```

职责：

- 部署 Verifier 合约。
- 部署 IdentityAuth 合约。
- 将 Verifier 地址传入 IdentityAuth。
- 输出部署地址。

### 11.6 注册与认证测试脚本

脚本名称：

```text
scripts/register-and-auth.ts
```

职责：

- 生成测试用户输入。
- 计算 commitment。
- 调用 `register`。
- 生成 proof。
- 调用 `authenticate`。
- 输出认证结果和 Gas 消耗。

---

## 12. 测试设计

### 12.1 功能测试

需要覆盖：

1. 用户可以成功注册身份承诺值。
2. 已注册用户可以使用正确 secret 和 salt 生成 proof。
3. 正确 proof 可以通过链上验证。
4. 错误 secret 无法通过验证。
5. 错误 salt 无法通过验证。
6. 未注册用户无法认证。

### 12.2 安全测试

需要覆盖：

1. 旧 proof 不能重复使用。
2. 已使用 nonce 不能再次使用。
3. 非注册用户不能使用他人 commitment 认证。
4. 修改 publicSignals 后验证失败。
5. 修改 proof 后验证失败。

### 12.3 性能测试

需要统计：

1. witness 生成时间。
2. proof 生成时间。
3. proof 文件大小。
4. proof 验证时间。
5. 链上验证 Gas 消耗。
6. 注册交易 Gas 消耗。
7. 认证交易 Gas 消耗。

这些指标可用于论文第四章“系统测试与结果分析”。

---

## 13. 论文实现边界

本项目是论文实验原型，不要求实现完整生产级身份系统。

必须实现：

1. 身份承诺生成。
2. zk-SNARKs 电路。
3. proof 生成。
4. Solidity Verifier。
5. 身份认证合约。
6. 注册流程。
7. 认证流程。
8. 防重放测试。
9. 基本性能测试。

可选实现：

1. 前端页面。
2. 后端服务。
3. 数据库。
4. 测试网部署。
5. 用户会话 Token。
6. 多用户管理页面。

不建议实现：

1. 真实身份证认证。
2. 手机号短信认证。
3. 生物特征认证。
4. 复杂 DID 系统。
5. 生产级密钥恢复系统。
6. 将用户隐私数据直接上链。

---

## 14. 编码规范

### 14.1 Solidity 编码规范

- 使用 Solidity `^0.8.20` 或更高版本。
- 所有外部输入必须校验。
- 不保存用户明文秘密。
- 认证成功后必须标记 nonce 已使用。
- 合约中应通过事件记录注册和认证结果。
- Verifier 合约由工具生成，不手动修改。
- IdentityAuth 合约保持简单，便于论文说明。

### 14.2 TypeScript 编码规范

- 使用 TypeScript。
- 脚本应拆分为清晰函数。
- 所有路径使用配置变量集中管理。
- 所有 proof、publicSignals、zkey、wasm 文件路径应显式定义。
- 证明生成失败时应输出明确错误信息。
- 测试脚本应输出耗时和 Gas 消耗。

### 14.3 Circom 编码规范

- 电路文件命名清晰。
- 明确区分 public input 和 private input。
- 选择 Poseidon 等电路友好哈希函数。
- 所有关键约束必须显式写出。
- nonce 必须进入约束，不能只作为外部参数存在。
- 电路应尽量保持简单，便于轻量化实验。

---

## 15. Cursor 生成代码时的注意事项

Cursor 在生成代码时应遵循以下原则：

1. 优先保证论文原型可运行，不追求复杂工程化。
2. 不要把用户身份秘密写入合约或数据库。
3. 不要把证明生成放到智能合约中。
4. 不要使用 SHA-256 作为默认电路哈希，优先使用 Poseidon。
5. 生成 Verifier 合约时应通过 SnarkJS 导出，不手写 verifier。
6. 所有注册和认证流程都应围绕 commitment、nonce、proof、publicSignals 展开。
7. 如果生成前端，前端只做演示，不承担安全存储职责。
8. 如果生成后端，后端只做辅助服务，不作为可信中心。
9. 测试必须覆盖错误 secret、错误 salt、重复 nonce、篡改 proof 等情况。
10. 代码和论文表述要保持一致，变量命名尽量与论文公式对应。

---

## 16. 关键公式与工程变量对应关系

论文公式：

```text
C = Hash(s || r)
```

工程实现：

```text
commitment = Poseidon(secret, salt)
```

论文公式：

```text
pi = Prove(pk, (C, nonce), (s, r))
```

工程实现：

```text
proof = generateProof(provingKey, {
  secret,
  salt,
  commitment,
  nonce
})
```

论文公式：

```text
Verify(vk, (C, nonce), pi) = true
```

工程实现：

```text
result = verifier.verifyProof(proof, publicSignals)
```

论文中的变量含义：

```text
s       -> secret
r       -> salt
C       -> commitment
nonce   -> nonce / challenge
pi      -> proof
pk      -> proving key
vk      -> verification key
```

---

## 17. 推荐开发顺序

建议按照以下顺序实现：

1. 编写最小 Circom 电路。
2. 使用固定输入测试 Poseidon commitment。
3. 编译电路并生成 r1cs、wasm。
4. 执行 Groth16 trusted setup。
5. 生成 proof 并用 SnarkJS 本地验证。
6. 导出 Solidity Verifier。
7. 编写 IdentityAuth 合约。
8. 部署 Verifier 和 IdentityAuth。
9. 实现 register 流程。
10. 实现 authenticate 流程。
11. 实现 nonce 防重放机制。
12. 编写 Hardhat 测试。
13. 统计证明生成时间和 Gas 消耗。
14. 整理论文实验结果。

---

## 18. 最小可行版本 MVP

MVP 只需要实现以下内容：

1. 一个 `identity_auth.circom` 电路。
2. 一个 proof 生成脚本。
3. 一个 SnarkJS 本地验证脚本。
4. 一个自动导出的 `Verifier.sol`。
5. 一个 `IdentityAuth.sol` 合约。
6. 一个注册测试。
7. 一个认证测试。
8. 一个重复 proof 失败测试。

MVP 完成后即可支撑论文第四章的“协议实现”和“测试分析”部分。

---

## 19. 项目最终交付内容

最终建议交付：

1. 电路文件。
2. 证明生成脚本。
3. 验证密钥和证明密钥。
4. Solidity 验证合约。
5. 身份认证业务合约。
6. 合约部署脚本。
7. 注册与认证测试脚本。
8. 性能测试结果。
9. 系统架构说明文档。
10. 论文中对应的设计与实现章节。

---

## 20. 总结

本项目采用基于 zk-SNARKs 的轻量化身份认证方案，通过身份承诺机制隐藏用户真实身份秘密，通过零知识证明完成身份合法性验证，通过链上智能合约实现公开可信的证明验证。系统设计重点在于保护用户隐私、降低中心化凭证存储风险、防止重放攻击，并通过链下证明生成与链上验证相结合的方式实现较好的工程可行性。

Cursor 在辅助开发本项目时，应始终围绕“链下生成证明、链上验证证明、身份秘密不上链、commitment 上链、nonce 防重放”这一核心架构展开。
