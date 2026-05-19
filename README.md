# 基于 zk-SNARKs 的轻量化身份认证协议

**无后端 MVP**：链下生成证明 + 链上验证；`nonce` 由 `IdentityAuth.requestNonce()` 发放。

## 前置依赖

1. **Node.js** 18+
2. **Circom 2**（需单独安装）：https://docs.circom.io/getting-started/installation/

```bash
# 示例（需 Rust）
cargo install --git https://github.com/iden3/circom circom
```

## 快速开始

```bash
npm install

# 1. 编译电路 → Groth16 setup → 导出 Verifier.sol
npm run circuit:all

# 2. 编译合约
npm run compile

# 3. 端到端演示（Hardhat 内置链）
npm run demo

# 4. 合约测试
npm test
```

## 无后端流程

| 步骤 | 位置 | 动作 |
|------|------|------|
| 注册 | 链下 | `secret` + `salt` → `commitment = Poseidon(secret, salt)` |
| 注册 | 链上 | `register(commitment)` |
| 认证 | 链上 | `requestNonce()` 获取挑战值 |
| 认证 | 链下 | 用 `nonce` 生成 Groth16 proof |
| 认证 | 链上 | `authenticate(proof, publicSignals, nonce)` |

敏感数据 `secret`、`salt` 永不离开本地。

链上会校验 `sessionHash == Poseidon(commitment, nonce)`（`poseidon-solidity`），与电路约束一致。

## 前端演示（可选）

```bash
# 终端 1：本地区块链
npx hardhat node

# 终端 2：部署并同步 wasm/zkey/合约地址
npm run deploy:local
npm run frontend:sync

# 终端 3：前端
npm run frontend:install
npm run frontend:dev
```

浏览器打开 http://localhost:5173 ，MetaMask 使用 Hardhat 链（chainId 31337）。详见 `frontend/README.md`。

## 目录说明

见 `.cursor/system-architecture.md` 与 `.cursor/implementation-steps.md`。

## 脚本

| 命令 | 说明 |
|------|------|
| `npm run circuit:compile` | 编译 Circom |
| `npm run circuit:setup` | Groth16 trusted setup |
| `npm run circuit:export-verifier` | 生成 `contracts/Verifier.sol` |
| `npm run proof:generate` | 本地生成并验证 proof |
| `npm run demo` | 注册 + 认证 + 重放失败演示 |
