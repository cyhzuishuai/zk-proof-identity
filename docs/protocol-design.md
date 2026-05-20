# 协议设计说明

与 `circuits/age/age_over_18.circom`、`CredentialVerifier.sol` 一致。

## 符号

| 符号 | 说明 |
|------|------|
| secret | 用户本地秘密，`userCommitment = Poseidon(secret, 0)` |
| credentialHash | 8 元 Poseidon 承诺（含 birthDate 等） |
| nullifierHash | `Poseidon(secret, appId, actionId, credentialType)` |
| nonceHash | `Poseidon(nonce, 0)` |

## 流程

1. 用户本地生成 secret / userCommitment
2. Issuer（后端）审核并签发年龄凭证
3. 登录：后端发 nonce → 本地 proof → `verifyCredential`
4. 链上记录 nullifier，触发 `CredentialVerified`

敏感字段（birthDate 等）不上链。
