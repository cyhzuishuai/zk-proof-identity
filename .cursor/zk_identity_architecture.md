# 基于 zk-SNARKs 的链上身份认证系统架构文档

## 1. 文档目标

本文档用于描述一个结合 zk-SNARKs 与区块链的轻量化身份认证系统架构。系统目标是在不暴露用户真实身份信息的前提下，使用户能够向链上智能合约或后端系统证明自己具备某类合法身份凭证。

当前系统暂时支持三类身份凭证：

1. 年龄凭证：证明用户满足年龄条件，例如年满 18 岁。
2. 学生身份凭证：证明用户是合法学生。
3. 驾驶凭证：证明用户持有合法驾驶资格。

系统采用“链下签发凭证、链下生成证明、链上验证证明”的混合架构。用户真实身份数据不直接上链，链上只保存公开验证所需的状态，例如 Issuer 公钥、Merkle Root、NullifierHash 和验证事件。

---

## 2. 总体架构

### 2.1 系统参与方

系统包含以下角色：

| 角色 | 说明 |
|---|---|
| 用户 User | 持有身份凭证，并在本地生成 zk proof |
| 凭证签发方 Issuer | 负责审核用户真实身份信息，并签发身份凭证 |
| 前端 DApp | 用户交互入口，负责发起证明生成与合约调用 |
| 前端 DApp Frontend | 注册/登录、提交身份材料、展示审核进度、本地生成 proof、调用合约 |
| 用户服务 Auth API（Go） | 手机号账户、JWT 会话、身份材料受理、**模拟管理员审核** |
| 凭证服务 Issuer API（Node） | Issuer 签名签发 credential、nonce 挑战、链上事件监听 |
| zk 电路系统 Circuit | 使用 Circom 描述身份认证约束 |
| 区块链合约 Contract | 负责链上 proof 验证、状态记录与事件发布 |
| 数据库 MySQL | 用户账户、审核单、凭证索引、链上验证同步（Auth API 主库） |

### 2.2 总体流程（两阶段）

**阶段 A：Onboarding — 注册 → 提交材料 → 审核 → 签发**

```text
用户注册（手机号 + 密码）
        ↓
客户端从密码派生 secret，计算 userCommitment（密码明文不上传、不入库）
        ↓
用户登录（手机号 + 密码）→ Auth API 发放 JWT
        ↓
用户在前端填写某一类身份材料并提交（年龄 / 学生 / 驾驶）
        ↓
Auth API 创建审核单（PENDING），前端展示「管理员审核中」转圈
        ↓
Auth API 模拟审核（延迟 + 规则校验）→ APPROVED / REJECTED
        ↓
审核通过 → Auth API 调用 Issuer API 签发对应类型 Credential
        ↓
Auth API 删除/脱敏身份材料原文，仅保留凭证索引
        ↓
前端收到 credential JSON，与本地 secret 一并存入 localStorage
```

**阶段 B：链上认证 — proof → 合约 → 事件**

```text
用户连接钱包，选择凭证类型
        ↓
Issuer API 生成 nonce 挑战
        ↓
用户本地用 secret + credential 生成 zk proof
        ↓
前端提交 proof 到 CredentialVerifier 合约
        ↓
链上验证 nullifier + Groth16 proof
        ↓
Issuer API 监听 CredentialVerified 事件，写入 MySQL
        ↓
业务准入 / 会话升级（可选）
```

### 2.3 架构示意图

```text
                         +------------------+
                         |      User        |
                         | phone / password |
                         | secret / cred    |
                         +--------+---------+
                                  |
                    register / login / submit materials
                                  v
+------------------+   JWT    +------------------+   internal HTTP   +------------------+
|    Frontend      | <------> |   Auth API (Go)  | ----------------> | Issuer API (Node)|
| React + Vite     |          |  MySQL           |   issue / nonce   |  Issuer 签名     |
| 转圈审核 UI      |          |  模拟管理员审核   |                   |  链上事件监听    |
+--------+---------+          +------------------+                   +--------+---------+
         |                                                                      |
         | generate proof                                                       |
         v                                                                      v
+------------------+                                                   +------------------+
| CredentialVerifier| <---------------- verified event -------------- |     MySQL        |
| + Groth16 Verifier|                                                  | chain_verifications|
+------------------+                                                   +------------------+
```

### 2.4 服务边界

| 能力 | Auth API（Go + MySQL） | Issuer API（Node，`issuer-service/`） |
|------|------------------------|-------------------------------------|
| 手机号注册 / 登录 | ✅ | — |
| 密码校验（bcrypt） | ✅ | — |
| userCommitment 索引 | ✅ | 签发时写入 |
| 三类身份材料表单受理 | ✅ | — |
| 模拟管理员审核 | ✅ | — |
| Issuer 私钥签名 credentialHash | — | ✅ |
| POST /challenge nonce | 代理或直连 | ✅ |
| 链上 CredentialVerified 监听 | 可选迁移 | ✅（当前） |
| 敏感 subject 明文长期存储 | ❌ 禁止 | 签发后即丢弃 |

Auth API 与 Issuer API 通过内网 HTTP 通信；生产环境 Issuer 端点不对公网暴露。

---

## 3. 核心设计原则

### 3.1 用户隐私不上链

链上不能保存以下敏感信息：

```text
真实姓名
身份证号
出生日期
学生证号
驾驶证号
手机号
完整凭证原文
Issuer 原始签名内容
```

链上只保存：

```text
issuerPublicKeyHash
credentialType
merkleRoot
nullifierHash
proof publicSignals
verified event
```

### 3.2 凭证唯一性

身份凭证模块签发的每一张凭证必须具有唯一性。

凭证唯一性由三个层面保证：

```text
credentialId 唯一：每一张凭证都有唯一编号
userCommitment 唯一：用户匿名身份承诺唯一
nullifierHash 唯一：每次认证场景下的使用记录唯一
```

凭证不是简单的“一个用户只能有一个凭证”，而是：

```text
一个用户可以拥有多张不同类型的凭证
每张凭证都有唯一 credentialId
每张凭证都绑定用户的 userCommitment
每张凭证都由可信 Issuer 签名
```

例如，同一个用户可以同时拥有：

```text
年龄凭证
学生身份凭证
驾驶凭证
```

### 3.3 链下数据与链上验证分离

系统不把身份原文放到链上，而是通过 zk proof 把“身份数据满足条件”转化为链上可验证结果。

```text
链下：身份审核、凭证签发、proof 生成
链上：proof 验证、nullifier 记录、事件发布
```

---

## 4. 三大核心模块

系统分为三个核心模块：

1. 身份凭证模块
2. zk 证明模块
3. 链上验证模块

---

# 模块一：身份凭证模块

## 4.1 模块定位

身份凭证模块负责凭证的创建、签发、管理和唯一性约束。该模块是整个系统的身份来源，决定用户是否拥有可被证明的合法身份属性。

该模块主要运行在链下，由后端服务和签发方 Issuer 共同完成。

## 4.2 模块职责

身份凭证模块需要完成以下功能：

```text
用户身份材料审核
生成用户匿名身份承诺 userCommitment
生成唯一凭证编号 credentialId
签发身份凭证 credential
Issuer 对 credentialHash 进行签名
维护凭证状态
支持凭证过期与吊销
```

## 4.3 支持的凭证类型

当前系统暂时支持三类凭证：

| 凭证类型 | 类型编码 | 证明目标 |
|---|---|---|
| 年龄凭证 | AGE_OVER_18 | 证明用户年满 18 岁 |
| 学生身份凭证 | STUDENT_IDENTITY | 证明用户是合法学生 |
| 驾驶凭证 | DRIVING_LICENSE | 证明用户具有合法驾驶资格 |

## 4.4 凭证统一数据结构

所有凭证都采用统一的基础结构：

```json
{
  "credentialId": "cred_001",
  "credentialType": "AGE_OVER_18",
  "userCommitment": "poseidon(secret)",
  "issuerId": "issuer_001",
  "issuedAt": "20260520",
  "expiresAt": "20270520",
  "salt": "random_salt",
  "credentialSubject": {},
  "signature": "issuer_signature"
}
```

字段说明：

| 字段 | 是否公开 | 说明 |
|---|---|---|
| credentialId | 私密或选择性公开 | 凭证唯一编号 |
| credentialType | 可公开 | 凭证类型 |
| userCommitment | 可公开 | 用户匿名身份承诺 |
| issuerId | 可公开 | 签发方编号 |
| issuedAt | 可公开 | 签发时间 |
| expiresAt | 可公开 | 过期时间 |
| salt | 私密 | 随机盐，防止凭证哈希碰撞 |
| credentialSubject | 私密 | 凭证具体属性内容 |
| signature | 私密 | Issuer 对凭证哈希的签名 |

## 4.5 凭证唯一性设计

### 4.5.1 credentialId 唯一

每张凭证都必须有唯一 `credentialId`。

推荐生成方式：

```text
credentialId = Hash(
    issuerId,
    userCommitment,
    credentialType,
    issuedAt,
    randomSalt
)
```

这样即使同一个用户申请同一种凭证，不同时间签发的凭证也不会重复。

### 4.5.2 userCommitment 与 secret（手机号账户）

**用户唯一标识**：手机号 `phone`（数据库 UNIQUE，登录账号）。

**zk secret**：与用户注册密码绑定，不再随机生成：

```text
password  ──KDF──>  secret（31 字节域元素，与电路一致）
secret    ──Poseidon(secret, 0)──>  userCommitment
```

推荐 KDF（前后端 `shared/` 同算法，仅客户端持有 password 明文）：

```text
secret = BigInt("0x" + SHA256( phone + "\0" + password )) mod FIELD_MODULUS
userCommitment = Poseidon(secret, 0)
```

约束：

```text
- 服务端只存 bcrypt(password)，不存 secret 明文
- 注册/登录时客户端本地计算 userCommitment 并上传索引
- 签发与 proof 生成均在客户端用 password 重新派生 secret
- userCommitment 与手机号一一对应，链上与链下均不暴露手机号
```

`userCommitment` 用于把凭证绑定到匿名身份，而不是绑定真实姓名或手机号。

### 4.5.3 凭证与用户绑定

Issuer 签发凭证时，必须把 `userCommitment` 写入凭证哈希：

```text
credentialHash = Poseidon(
    credentialId,
    credentialType,
    userCommitment,
    credentialSubjectHash,
    issuerId,
    issuedAt,
    expiresAt,
    salt
)
```

然后：

```text
signature = Sign(issuerPrivateKey, credentialHash)
```

用户生成 proof 时，需要证明：

```text
我知道 secret
Poseidon(secret) = userCommitment
该 userCommitment 被写入 Issuer 签发的合法凭证中
```

### 4.5.4 nullifierHash 唯一

为了防止用户在同一场景下重复认证，需要生成 nullifier：

```text
nullifierHash = Poseidon(secret, appId, actionId, credentialType)
```

其中：

| 字段 | 说明 |
|---|---|
| secret | 用户本地秘密值 |
| appId | 应用编号 |
| actionId | 认证动作编号，例如 login、vote、claim |
| credentialType | 凭证类型 |

链上合约记录：

```solidity
mapping(uint256 => bool) public usedNullifiers;
```

如果某个 `nullifierHash` 已经被使用，则同一用户不能在同一场景重复认证。

---

## 4.6 年龄凭证设计

### 4.6.1 凭证目标

年龄凭证用于证明：

```text
用户年满 18 岁
```

但不暴露：

```text
真实生日
身份证号
姓名
```

### 4.6.2 年龄凭证数据结构

```json
{
  "credentialId": "cred_age_001",
  "credentialType": "AGE_OVER_18",
  "userCommitment": "123456789",
  "issuerId": "kyc_issuer_001",
  "issuedAt": "20260520",
  "expiresAt": "20270520",
  "credentialSubject": {
    "birthDate": "20030812"
  },
  "salt": "random_salt",
  "signature": "issuer_signature"
}
```

### 4.6.3 证明关系

zk 电路需要证明：

```text
1. 用户持有 Issuer 签发的合法年龄凭证
2. birthDate <= adultThresholdDate
3. userCommitment = Poseidon(secret)
4. nullifierHash = Poseidon(secret, appId, actionId, credentialType)
```

例如当前日期为 `2026-05-20`，则年满 18 岁阈值为：

```text
adultThresholdDate = 20080520
```

只要：

```text
birthDate <= 20080520
```

就说明用户满足年满 18 岁要求。

---

## 4.7 学生身份凭证设计

### 4.7.1 凭证目标

学生身份凭证用于证明：

```text
用户是某学校、学院或教育机构的合法学生
```

但不暴露：

```text
真实姓名
学号
班级
完整学生证信息
```

### 4.7.2 学生身份凭证数据结构

```json
{
  "credentialId": "cred_student_001",
  "credentialType": "STUDENT_IDENTITY",
  "userCommitment": "123456789",
  "issuerId": "school_issuer_001",
  "issuedAt": "20260520",
  "expiresAt": "20270630",
  "credentialSubject": {
    "schoolId": "school_001",
    "studentStatus": "ACTIVE",
    "enrollmentYear": "2023"
  },
  "salt": "random_salt",
  "signature": "issuer_signature"
}
```

### 4.7.3 证明关系

zk 电路需要证明：

```text
1. 用户持有学校 Issuer 签发的合法学生凭证
2. studentStatus = ACTIVE
3. 凭证未过期
4. userCommitment = Poseidon(secret)
5. nullifierHash 计算正确
```

可选公开信号：

```text
schoolIdHash
credentialType
expiresAt
nullifierHash
```

这样系统可以知道用户属于某个合法学校范围，但不知道具体学号和姓名。

---

## 4.8 驾驶凭证设计

### 4.8.1 凭证目标

驾驶凭证用于证明：

```text
用户持有合法驾驶资格
```

但不暴露：

```text
驾驶证号
真实姓名
身份证号
详细住址
```

### 4.8.2 驾驶凭证数据结构

```json
{
  "credentialId": "cred_driver_001",
  "credentialType": "DRIVING_LICENSE",
  "userCommitment": "123456789",
  "issuerId": "driver_issuer_001",
  "issuedAt": "20260520",
  "expiresAt": "20300520",
  "credentialSubject": {
    "licenseClass": "C1",
    "licenseStatus": "VALID"
  },
  "salt": "random_salt",
  "signature": "issuer_signature"
}
```

### 4.8.3 证明关系

zk 电路需要证明：

```text
1. 用户持有合法 Issuer 签发的驾驶凭证
2. licenseStatus = VALID
3. licenseClass 满足业务要求
4. 凭证未过期
5. userCommitment = Poseidon(secret)
6. nullifierHash 计算正确
```

可选场景：

```text
租车平台准入
车辆服务平台认证
链上驾驶资格访问控制
```

---

# 模块二：zk 证明模块

## 5.1 模块定位

zk 证明模块负责把用户持有的身份凭证转换为可验证的零知识证明。该模块核心目标是在不暴露凭证原文的情况下，证明凭证满足业务条件。

该模块主要包含：

```text
Circom 电路
witness 生成器
Groth16 proof 生成
publicSignals 生成
verification key 管理
```

## 5.2 模块职责

zk 证明模块需要完成：

```text
定义凭证验证电路
验证 Issuer 签名
验证凭证类型
验证凭证属性条件
验证凭证有效期
计算 userCommitment
计算 nullifierHash
绑定 nonce 防止重放攻击
生成 proof 和 publicSignals
```

## 5.3 证明输入设计

### 5.3.1 私密输入 private inputs

私密输入只在用户本地参与 witness 计算，不提交给链上或后端。

```text
secret
credentialId
credentialType
credentialSubject
salt
issuerSignature
issuerPublicKey
issuedAt
expiresAt
nonce
```

不同凭证还会有不同私密字段：

```text
年龄凭证：birthDate
学生凭证：studentStatus、schoolId、enrollmentYear
驾驶凭证：licenseStatus、licenseClass
```

### 5.3.2 公开输入 public signals

公开输入会参与链上验证。

```text
credentialType
issuerPublicKeyHash
merkleRoot
nullifierHash
appId
actionId
nonceHash
currentDate
```

部分业务可选公开：

```text
schoolIdHash
licenseClassHash
adultThresholdDate
```

### 5.3.3 不公开字段

系统不公开：

```text
birthDate
studentId
realName
licenseNumber
credentialId 原文
signature 原文
secret
```

## 5.4 通用电路约束

三类凭证可以共用一套通用凭证验证逻辑：

```text
1. 计算 userCommitment：
   userCommitment = Poseidon(secret)

2. 计算 credentialHash：
   credentialHash = Poseidon(
       credentialId,
       credentialType,
       userCommitment,
       credentialSubjectHash,
       issuerId,
       issuedAt,
       expiresAt,
       salt
   )

3. 验证 Issuer 签名：
   VerifySignature(issuerPublicKey, credentialHash, issuerSignature) = true

4. 验证凭证未过期：
   currentDate <= expiresAt

5. 计算 nullifierHash：
   nullifierHash = Poseidon(secret, appId, actionId, credentialType)

6. 绑定登录挑战：
   nonceHash = Poseidon(nonce)
```

## 5.5 不同凭证的业务约束

### 5.5.1 年龄凭证约束

```text
credentialType = AGE_OVER_18
birthDate <= adultThresholdDate
```

### 5.5.2 学生身份凭证约束

```text
credentialType = STUDENT_IDENTITY
studentStatus = ACTIVE
currentDate <= expiresAt
```

### 5.5.3 驾驶凭证约束

```text
credentialType = DRIVING_LICENSE
licenseStatus = VALID
licenseClass 满足业务要求
currentDate <= expiresAt
```

## 5.6 证明生成流程

```text
用户选择认证类型
        ↓
前端请求后端生成 nonce
        ↓
用户本地加载 credential 和 secret
        ↓
生成 input.json
        ↓
通过 witness generator 生成 witness.wtns
        ↓
使用 snarkjs groth16 prove 生成 proof.json 和 public.json
        ↓
前端提交 proof 和 publicSignals 到链上合约
```

## 5.7 电路文件规划

```text
circuits/
├── common/
│   ├── credential_hash.circom
│   ├── nullifier.circom
│   ├── signature_verify.circom
│   └── date_compare.circom
├── age/
│   └── age_over_18.circom
├── student/
│   └── student_identity.circom
├── driving/
│   └── driving_license.circom
└── main.circom
```

---

# 模块三：链上验证模块

## 6.1 模块定位

链上验证模块负责在区块链上验证 zk proof，并记录认证结果。该模块通过智能合约实现公开可信验证，使认证结果可以被多个 DApp 或后端系统复用。

## 6.2 模块职责

链上验证模块需要完成：

```text
保存可信 Issuer 信息
保存有效 Merkle Root
调用 Groth16 Verifier 验证 proof
检查 nullifierHash 是否已经使用
记录认证结果
发出认证事件
提供后端或其他合约查询接口
```

## 6.3 合约组成

建议拆分为三个合约：

```text
IssuerRegistry.sol
CredentialVerifier.sol
Groth16Verifier.sol
```

### 6.3.1 IssuerRegistry.sol

负责管理可信签发方：

```solidity
mapping(bytes32 => bool) public trustedIssuers;
```

主要功能：

```text
添加 Issuer
移除 Issuer
查询 Issuer 是否可信
```

### 6.3.2 Groth16Verifier.sol

由 `snarkjs` 根据电路自动生成，负责底层 proof 验证。

```solidity
function verifyProof(
    uint[2] memory a,
    uint[2][2] memory b,
    uint[2] memory c,
    uint[] memory input
) public view returns (bool);
```

### 6.3.3 CredentialVerifier.sol

业务验证合约，负责接收 proof 并处理认证状态。

核心状态：

```solidity
mapping(uint256 => bool) public usedNullifiers;
mapping(address => mapping(uint256 => bool)) public verifiedCredentials;
```

其中：

```text
usedNullifiers[nullifierHash] = true
```

表示某个认证场景已经被使用过。

## 6.4 合约验证流程

```text
前端提交 proof + publicSignals
        ↓
CredentialVerifier 解析 publicSignals
        ↓
检查 issuerPublicKeyHash 是否可信
        ↓
检查 nullifierHash 是否已使用
        ↓
调用 Groth16Verifier.verifyProof()
        ↓
验证成功后写入 usedNullifiers
        ↓
记录用户认证状态
        ↓
触发 CredentialVerified 事件
```

## 6.5 事件设计

```solidity
event CredentialVerified(
    address indexed user,
    uint256 indexed credentialType,
    uint256 indexed nullifierHash,
    bytes32 issuerHash,
    uint256 timestamp
);
```

事件用途：

```text
后端监听认证成功事件
其他 DApp 判断用户是否完成认证
论文实验统计认证次数和 gas 消耗
```

## 6.6 核心合约伪代码

```solidity
contract CredentialVerifier {
    mapping(uint256 => bool) public usedNullifiers;
    mapping(bytes32 => bool) public trustedIssuers;

    IGroth16Verifier public verifier;

    event CredentialVerified(
        address indexed user,
        uint256 indexed credentialType,
        uint256 indexed nullifierHash,
        bytes32 issuerHash,
        uint256 timestamp
    );

    function verifyCredential(
        uint256 credentialType,
        uint256 nullifierHash,
        bytes32 issuerHash,
        uint256[] calldata publicSignals,
        Proof calldata proof
    ) external {
        require(trustedIssuers[issuerHash], "Untrusted issuer");
        require(!usedNullifiers[nullifierHash], "Nullifier already used");

        bool ok = verifier.verifyProof(
            proof.a,
            proof.b,
            proof.c,
            publicSignals
        );

        require(ok, "Invalid proof");

        usedNullifiers[nullifierHash] = true;

        emit CredentialVerified(
            msg.sender,
            credentialType,
            nullifierHash,
            issuerHash,
            block.timestamp
        );
    }
}
```

---

## 7. 用户账户与凭证签发流程（v3）

### 7.1 注册

```text
POST /api/v1/auth/register
Body: { phone, password, userCommitment }

1. 校验手机号格式与国内号段（11 位）
2. bcrypt 哈希 password 写入 users.password_hash
3. 写入 users.phone、users.user_commitment（客户端已算好）
4. 返回 { token }（JWT，sub=phone）
```

客户端在注册页：

```text
1. 用户输入手机号、密码、确认密码
2. secret = deriveSecret(phone, password)
3. userCommitment = Poseidon(secret, 0)
4. 调用 register，成功后 token 存 sessionStorage
5. password 不落盘；后续登录重新输入或由用户选择「记住手机号」
```

### 7.2 登录

```text
POST /api/v1/auth/login
Body: { phone, password }

1. 查 users  by phone
2. bcrypt.Compare(password, password_hash)
3. 返回 JWT + userCommitment（供前端展示与凭证列表）
```

登录成功后客户端同样本地 `deriveSecret`，用于后续 proof；**不向服务端回传 password**。

### 7.3 提交身份材料（三类）

用户已登录，在前端选择凭证类型并填写表单，**直接输入**审核所需字段（MVP 不做 OCR/文件上传）。

| 凭证类型 | 表单字段 | 审核规则（模拟管理员） |
|----------|----------|------------------------|
| 年龄 AGE_OVER_18 | `realName`（可选展示）、`birthDate`（YYYYMMDD） | `birthDate <= adultThresholdDate` |
| 学生 STUDENT_IDENTITY | `realName`、`schoolName`、`studentId`、`enrollmentYear` | 学年合理、studentId 非空 |
| 驾驶 DRIVING_LICENSE | `realName`、`licenseNumber`、`licenseClass`（C1/C2…）、`licenseStatus` | status=VALID、class 在白名单 |

```text
POST /api/v1/applications
Authorization: Bearer <JWT>
Body: { credentialType, subject: { ... } }

→ 201 { applicationId, status: "PENDING" }
```

### 7.4 模拟管理员审核（转圈 UI）

**前端**：提交后立即进入「审核中」全屏或卡片内 **Spinner**，轮询或 SSE 查询状态。

```text
GET /api/v1/applications/:id
→ { status: "PENDING" | "APPROVED" | "REJECTED", credential?, rejectReason? }
```

**Auth API 后台 goroutine**（模拟人工审核）：

```text
1. 收到申请 → status = PENDING
2. sleep(2~4s)  // 模拟审核耗时
3. 按 credentialType 执行规则校验（同 7.3 表）
4. 失败 → REJECTED + rejectReason
5. 成功 → 调用 Issuer API POST /internal/credentials/issue
6. 写入 credentials 索引，status = APPROVED
7. 删除 identity_applications.subject_payload（或整行归档）
8. 返回 credential JSON 给轮询接口
```

前端 `APPROVED` 后：停止转圈，展示「签发成功」，将 `credential` + 本地 `secret` 写入 `localStorage`（按类型分 key）。

### 7.5 Issuer API 内部签发

```text
POST /internal/credentials/issue   // 仅内网，Header: X-Internal-Token
Body: {
  userCommitment,
  credentialType,
  subject,        // birthDate / schoolId hash 等
  phone           // 仅写审计日志，不进 credential JSON
}

→ { credential, adultThresholdDate?, ttlSeconds }
```

Issuer API 逻辑见 `issuer-service/src/credential/issue.ts`；年龄凭证 TTL 默认 3600 秒。

### 7.6 用户凭证列表

```text
GET /api/v1/credentials/me
→ [{ credentialType, issuedAt, expiresAt, status }]
```

完整 credential 正文仅在下发时返回一次；之后用户依赖 localStorage，丢失需重新申请。

---

## 8. 登录与链上认证流程设计

### 8.1 账户登录 vs 链上认证

| 步骤 | 类型 | 说明 |
|------|------|------|
| 手机号 + 密码 | 账户登录 | Auth API JWT，进入 DApp |
| 钱包连接 | 链上身份 | 调用合约时的 `msg.sender` |
| zk proof + 合约 | 链上认证 | 证明持有合法凭证，记录 nullifier |

二者独立：可先账户登录再连钱包做链上认证。

### 8.2 通用链上认证流程

```text
1. 用户连接钱包
2. 选择已签发的凭证类型
3. Auth API POST /api/v1/challenge { walletAddress }
4. 客户端 deriveSecret(password) + 加载 localStorage credential
5. 本地生成 Groth16 proof
6. 前端调用 CredentialVerifier.verifyCredential()
7. 合约验证 → CredentialVerified 事件
8. Issuer API 监听事件写入 chain_verifications
9. （可选）Auth API 将会话标记为 on_chain_verified
```

### 8.3 年龄认证登录

```text
证明目标：birthDate <= adultThresholdDate，且凭证未过期（客户端 + 后续电路约束）
```

### 8.4 学生身份认证登录

```text
证明目标：studentStatus = ACTIVE，凭证未过期
```

### 8.5 驾驶凭证认证登录

```text
证明目标：licenseStatus = VALID，licenseClass 满足业务要求
```

---

## 9. 数据库设计（MySQL）

Auth API 使用 MySQL 8；Issuer API 链上同步表可同库不同 schema 或继续 SQLite 后迁移。

### 9.1 users

```sql
CREATE TABLE users (
    id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    phone         VARCHAR(20)  NOT NULL UNIQUE COMMENT '登录唯一 ID',
    password_hash VARCHAR(255) NOT NULL,
    user_commitment VARCHAR(78) NOT NULL UNIQUE,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_commitment (user_commitment)
);
```

### 9.2 identity_applications（审核单）

```sql
CREATE TABLE identity_applications (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id         BIGINT UNSIGNED NOT NULL,
    credential_type TINYINT NOT NULL COMMENT '1=AGE 2=STUDENT 3=DRIVING',
    subject_payload JSON NOT NULL COMMENT '审核期临时存储，通过后删除',
    status          ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
    reject_reason   VARCHAR(512) NULL,
    credential_id_hash VARCHAR(78) NULL COMMENT '签发后关联',
    created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    reviewed_at     TIMESTAMP NULL,
    FOREIGN KEY (user_id) REFERENCES users(id),
    INDEX idx_user_status (user_id, status)
);
```

### 9.3 credentials（索引，无 subject 明文）

```sql
CREATE TABLE credentials (
    id                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    credential_id_hash VARCHAR(78) NOT NULL UNIQUE,
    user_id            BIGINT UNSIGNED NOT NULL,
    credential_type    TINYINT NOT NULL,
    issuer_id          VARCHAR(32) NOT NULL,
    issued_at          BIGINT NOT NULL COMMENT 'Unix 秒',
    expires_at         BIGINT NOT NULL COMMENT 'Unix 秒',
    status             VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    INDEX idx_user_type (user_id, credential_type)
);
```

### 9.4 challenges

```sql
CREATE TABLE challenges (
    id             BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    wallet_address VARCHAR(128) NOT NULL,
    nonce          VARCHAR(78) NOT NULL UNIQUE,
    used           TINYINT(1) NOT NULL DEFAULT 0,
    created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 9.5 chain_verifications

```sql
CREATE TABLE chain_verifications (
    id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    tx_hash         VARCHAR(128) NOT NULL UNIQUE,
    wallet_address  VARCHAR(128) NOT NULL,
    credential_type TINYINT NOT NULL,
    nullifier_hash  VARCHAR(78) NOT NULL UNIQUE,
    issuer_hash     VARCHAR(78) NOT NULL,
    block_number    BIGINT NOT NULL,
    verified_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**隐私策略**：`identity_applications.subject_payload` 在 `APPROVED` 后 **DELETE 或置 NULL**；`credentials` 表永不存 birthDate / 学号 / 驾照号明文。

---

## 10. 推荐目录结构

```text
zk-proof-identity/
├── shared/                          # TS：凭证类型、Poseidon、secret KDF
│   ├── credential-types.ts
│   ├── credential-crypto.ts
│   └── secret-kdf.ts                # deriveSecret(phone, password)
├── auth-service/                    # Go + MySQL（新建）
│   ├── cmd/server/main.go
│   ├── internal/
│   │   ├── handler/                 # auth, application, credential
│   │   ├── service/                 # review simulator, issuer client
│   │   ├── repository/
│   │   └── middleware/              # JWT
│   ├── migrations/
│   └── go.mod
├── issuer-service/                  # Node Issuer API（内网 :3001）
│   └── src/credential/issue.ts
├── frontend/
│   └── src/
│       ├── pages/
│       │   ├── LoginPage.tsx
│       │   ├── RegisterPage.tsx
│       │   ├── ApplyCredentialPage.tsx   # 三类材料 Tab
│       │   ├── ApplicationStatusPage.tsx # 转圈 + 轮询
│       │   └── AgeVerifyPage.tsx         # 链上认证
│       ├── auth/                    # token, deriveSecret
│       └── api/                     # auth-service 客户端
├── circuits/ …
├── contracts/ …
└── scripts/ …
```

---

## 11. 技术选型

| 层级 | 技术 |
|------|------|
| zk 电路 | Circom |
| proof 工具 | snarkjs |
| 证明系统 | Groth16 |
| 哈希 | Poseidon（circomlibjs / Go 侧调用 wasm 或预计算） |
| 智能合约 | Solidity + Hardhat |
| 前端 | React + Vite + React Router |
| **用户 / 审核 API** | **Go 1.22+（gin 或 chi）+ MySQL 8** |
| **Issuer / 链监听** | Node.js + Express（`issuer-service/`） |
| 密码 | bcrypt（cost=12） |
| 会话 | JWT（HS256，24h） |
| 链环境 | Hardhat 本地 / Sepolia |

---

## 12. 安全设计

## 12.1 防止凭证伪造

通过 Issuer 签名保证凭证真实性：

```text
只有可信 Issuer 才能签发合法 credential
电路内验证 Issuer 签名
合约检查 issuerPublicKeyHash 是否可信
```

## 12.2 防止重复认证

通过 nullifierHash 防止重复使用：

```text
nullifierHash = Poseidon(secret, appId, actionId, credentialType)
```

链上记录：

```text
usedNullifiers[nullifierHash] = true
```

## 12.3 防止重放攻击

每次认证由后端生成 nonce，电路绑定：

```text
nonceHash = Poseidon(nonce)
```

同一个 proof 不能在其他登录挑战中重复使用。

## 12.4 防止隐私泄露

系统只公开必要字段：

```text
proof
publicSignals
nullifierHash
issuerHash
credentialType
```

不公开：

```text
birthDate
studentId
licenseNumber
realName
secret
signature
```

## 12.5 凭证吊销

可以设计凭证吊销列表：

```text
revokedCredentialRoot
```

或者在链上维护：

```solidity
mapping(bytes32 => bool) public revokedCredentialHashes;
```

论文实现阶段可以先保留扩展接口，不一定完整实现吊销功能。

---

## 13. 三类凭证的对比

| 凭证类型 | 私密字段 | 公开字段 | 证明目标 |
|---|---|---|---|
| 年龄凭证 | birthDate | adultThresholdDate | 证明年满 18 岁 |
| 学生身份凭证 | studentStatus、schoolId、学号等 | schoolIdHash 或 issuerHash | 证明是合法学生 |
| 驾驶凭证 | licenseNumber、licenseStatus、licenseClass | licenseClassHash 或 issuerHash | 证明有合法驾驶资格 |

---

## 14. 最小可行版本 MVP

为了降低毕业设计实现复杂度，建议 MVP 版本按以下范围实现：

### 14.1 必须实现

```text
1. 手机号 + 密码注册 / 登录（secret 由密码派生，userCommitment 索引）
2. 前端三类身份材料表单 + 提交
3. Go Auth API：模拟管理员审核（PENDING → 转圈 → APPROVED/REJECTED）
4. 审核通过后 Issuer 签发唯一凭证（年龄凭证优先打通 E2E）
5. 年龄凭证 zk proof + CredentialVerifier 链上验证
6. nullifier 防重复 + nonce 防重放
7. Issuer API 监听 CredentialVerified 事件
```

### 14.2 可选实现

```text
1. 学生 / 驾驶电路与链上 Verifier
2. 审核 SSE 推送（替代轮询）
3. Auth API 与 Issuer API 合并为单一 Go 服务
4. 凭证吊销、Merkle 白名单
5. 真实管理员后台（替代模拟审核）
```

### 14.3 推荐实现顺序

```text
第一阶段：shared secret-kdf + Go Auth 骨架 + MySQL 迁移
第二阶段：前端注册 / 登录 / 年龄材料提交 + 转圈审核 UI
第三阶段：Auth → Issuer 内部签发联调 + localStorage 存 credential
第四阶段：年龄链上认证（现有 /age 页改造，需登录态）
第五阶段：学生 / 驾驶材料表单 + 签发（电路 P2）
第六阶段：实验数据与论文
```

---

## 15. 示例：从注册到链上认证的完整流程

```text
1. 用户注册 phone=13800138000, password=*** 
2. 客户端 deriveSecret → userCommitment，Auth API 存索引
3. 用户登录，进入「申请凭证」页，选择年龄凭证，填写 birthDate=20030812
4. 提交 → 前端 Spinner「管理员审核中…」
5. 2~4s 后 Auth API 校验通过，调用 Issuer 签发 AGE_OVER_18（TTL 1h）
6. 前端收到 credential，与 secret 存 localStorage
7. 用户进入 /age，连接钱包，请求 nonce
8. 本地生成 proof（birthDate <= adultThresholdDate）
9. 调用 verifyCredential()，链上记录 nullifier
10. Issuer API 监听事件，MySQL 写入 chain_verifications
```

---

## 16. 前端页面与路由（双应用）

| 应用 | 端口 | 目录 | 路由 |
|------|------|------|------|
| **签发中心** | **5173** | `frontend-issuer/` | `/register` `/login` `/apply` `/apply/:id` `/credentials` |
| **验证门户** | **5174** | `frontend/` | `/age` |

跨端口凭证传递：签发端审核通过后 **下载凭证包 JSON** → 验证端 **导入文件** + 输入注册密码派生 secret。

**转圈组件**：`status === PENDING'` 时展示 `Spinner` + 文案「管理员正在审核您的材料，请稍候…」；`APPROVED` 展示成功与凭证摘要；`REJECTED` 展示 `rejectReason` 与重新申请入口。

**路由守卫**：`/apply`、`/age` 需 JWT；未登录跳转 `/login`。

---

## 17. Auth API 接口一览

| 方法 | 路径 | 鉴权 | 说明 |
|------|------|------|------|
| POST | `/api/v1/auth/register` | 无 | 注册 |
| POST | `/api/v1/auth/login` | 无 | 登录 |
| GET | `/api/v1/auth/me` | JWT | 当前用户 |
| POST | `/api/v1/applications` | JWT | 提交身份材料 |
| GET | `/api/v1/applications/:id` | JWT | 查询审核状态（轮询） |
| GET | `/api/v1/applications` | JWT | 我的申请列表 |
| GET | `/api/v1/credentials/me` | JWT | 凭证索引列表 |
| GET | `/health` | 无 | 健康检查 |

Auth API 提供 `POST /api/v1/challenge`；Issuer API 仅内网 `POST /internal/credentials/issue`。

---

## 18. 论文表述建议

可以在论文中将系统描述为：

```text
本系统设计了一种基于 zk-SNARKs 的链上可验证身份认证架构。系统通过身份凭证模块完成用户身份属性的链下审核与唯一凭证签发，通过 zk 证明模块将凭证属性验证转化为零知识证明，并通过链上验证模块实现公开可信的 proof 验证与认证状态记录。系统暂时支持年龄凭证、学生身份凭证和驾驶凭证三类身份凭证，能够在不暴露用户真实身份信息的前提下，实现年满 18 岁认证、学生身份认证和驾驶资格认证等应用场景。
```

---

## 19. 总结

本架构的核心思想是：

```text
凭证链下签发
隐私本地保留
证明本地生成
结果链上验证
状态公开可信
```

系统通过唯一凭证设计保证凭证不可混淆，通过 zk proof 保证身份属性可验证但不泄露，通过区块链保证认证状态公开、可追溯、难篡改。该架构既能体现 zk-SNARKs 的隐私保护优势，也能体现区块链在公开验证和状态可信方面的价值。
