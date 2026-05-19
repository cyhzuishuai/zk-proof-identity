# zk 身份认证前端演示

React + Vite + 浏览器内 SnarkJS 证明生成。

## 前置

1. 根目录已执行 `npm run circuit:all` 与 `npm run compile`
2. 启动本地区块链并部署：

```bash
# 终端 1
npx hardhat node

# 终端 2（根目录）
npm run deploy:local
```

3. 同步 wasm / zkey / ABI / 部署地址：

```bash
npm run frontend:sync
```

## 开发

```bash
cd frontend && npm install
npm run dev
# 或根目录：npm run frontend:dev
```

浏览器打开 http://localhost:5173 ，MetaMask 连接 Hardhat 链（chainId 31337）。

## 流程

- **注册**：口令 → 本地 secret/salt → commitment → `register`
- **登录**：`requestNonce` → 本地 proof → `authenticate`

凭证保存在 `localStorage`（演示用途，生产需加密存储）。
