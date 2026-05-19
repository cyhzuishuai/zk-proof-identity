# 协议设计说明

与 `circuits/identity_auth.circom`、`contracts/IdentityAuth.sol` 命名一致。

## 符号

| 符号 | 代码变量 | 说明 |
|------|----------|------|
| s | `secret` | 身份秘密（仅本地） |
| r | `salt` | 随机盐（仅本地） |
| C | `commitment` | `Poseidon(s, r)`，公开 |
| n | `nonce` | 挑战值，合约 `requestNonce()` 发放 |
| H | `sessionHash` | `Poseidon(C, n)`，公开 |

## 注册

1. 链下计算 `C = Poseidon(secret, salt)`。
2. 链上 `register(C)`，映射 `msg.sender → C`。

## 认证

1. 链上 `requestNonce()` → `n`，写入 `pendingNonce[msg.sender]`。
2. 链下 Groth16 证明：
   - `Poseidon(secret, salt) = C`
   - `Poseidon(C, n) = sessionHash`
3. 链上 `authenticate(proof, [C, sessionHash], n)`：
   - 已注册、nonce 未使用、`pendingNonce == n`
   - `publicSignals[0] == commitments[msg.sender]`
   - `publicSignals[1] == Poseidon(C, n)`（链上 PoseidonT3）
   - `Groth16Verifier.verifyProof`
   - 标记 `usedNonces[keccak256(n)]`

敏感数据 `secret`、`salt` 不上链、不入库。
