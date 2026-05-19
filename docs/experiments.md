# 实验与性能数据

> 由 `npm test`（含 `test/proof.test.ts`）与 `npm run demo` 在本地 Hardhat 网络生成，供论文「系统测试与结果分析」引用。

## 电路规模（`identity_auth.circom`）

| 指标 | 数值 |
|------|------|
| 非线性约束 | 486 |
| 线性约束 | 548 |
| 公开输入 | 2（`commitment`, `sessionHash`） |
| 私有输入 | 3（`secret`, `salt`, `nonce`） |

## 链下性能（示例：本地 WSL，单次）

运行 `npm run test:proof` 可刷新 `docs/benchmark-latest.json`。

| 指标 | 示例值 |
|------|--------|
| witness 生成 | ~44 ms |
| proof 生成 | ~607 ms |
| 本地验证 | ~18 ms |
| proof 大小 | ~723 bytes (JSON) |

## 链上 Gas（Hardhat 本地，含 Poseidon 库链接）

| 交易 | 约 Gas |
|------|--------|
| `register(commitment)` | ~45,550 |
| `authenticate(...)` | ~287,348 |

完整端到端：`npm run demo`。

## 安全用例（自动化）

`npm test` 覆盖：

- 正确注册与认证
- 错误 `secret` / `salt`
- 未注册用户
- nonce 重放、`sessionHash` 与 nonce 绑定（`SessionHashMismatch`）
- 篡改 `publicSignals`
