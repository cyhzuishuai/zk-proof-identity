# 实现说明

## 环境

- Node.js 18+
- [Circom 2](https://docs.circom.io/getting-started/installation/)（本仓库已用 2.2.3 验证）
- `npm install`

## 构建零知识部分

```bash
npm run circuit:all   # 编译 → Groth16 setup → 导出 Verifier.sol
npm run compile       # 编译 Solidity（含 Verifier + IdentityAuth）
```

`setup-groth16.ts` 从 Google Cloud 下载 `powersOfTau28_hez_final_12.ptau`（Hermez S3 已不可用）。

## 运行

```bash
npm test              # 合约 + 防重放 + 链下性能
npm run demo          # Hardhat 内置链端到端
npm run proof:generate
npm run deploy:local  # 需先启动 hardhat node
```

## 合约部署注意

`IdentityAuth` 依赖 `poseidon-solidity` 的 `PoseidonT3` 库，部署时需先部署库并链接（见 `scripts/deploy.ts`、`test/helpers/zk.ts`）。

## 目录

| 路径 | 作用 |
|------|------|
| `circuits/` | Circom 电路 |
| `build/` | r1cs、wasm、ptau |
| `zkey/` | zkey、verification_key.json |
| `contracts/` | Verifier（导出）、IdentityAuth |
| `scripts/` | 编译、setup、证明、部署、演示 |
| `test/` | 合约与安全、性能测试 |
| `frontend/` | React 演示 UI（Vite） |

## 前端

见 `frontend/README.md`。`npm run frontend:sync` 将 wasm、zkey、ABI 与 `deployments.json` 同步到 `frontend/public/`。

架构与步骤详见 `.cursor/system-architecture.md`、`.cursor/implementation-steps.md`。
