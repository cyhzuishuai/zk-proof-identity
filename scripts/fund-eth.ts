/**
 * 从 Hardhat 默认账户（#0）向指定地址转 ETH（本地链 localhost:8545）
 *
 * 用法：
 *   npm run fund -- 0x你的地址
 *   npm run fund -- 0x你的地址 2        # 转 2 ETH
 *
 * 需先启动：npx hardhat node
 */
import { ethers } from "ethers";

/** Hardhat 默认助记词（npx hardhat node 账户 #0） */
const HARDHAT_MNEMONIC =
  "test test test test test test test test test test test junk";

const RPC_URL = process.env.HARDHAT_RPC ?? "http://127.0.0.1:8545";

function parseArgs(): { to: string; amountEth: string } {
  const addressRe = /^0x[0-9a-fA-F]{40}$/;
  const amountRe = /^\d+(\.\d+)?$/;

  const addresses = process.argv.filter((a) => addressRe.test(a));
  const to = addresses[addresses.length - 1];
  if (!to) {
    throw new Error(
      "请提供接收地址。\n用法: npm run fund -- 0x地址 [数量ETH，默认1]"
    );
  }

  const amounts = process.argv.filter((a) => amountRe.test(a));
  const amountEth = amounts.length > 0 ? amounts[amounts.length - 1] : "1";

  return { to, amountEth };
}

async function main() {
  const { to, amountEth } = parseArgs();
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const sender = ethers.HDNodeWallet.fromPhrase(HARDHAT_MNEMONIC).connect(
    provider
  );
  const value = ethers.parseEther(amountEth);

  const balanceBefore = await provider.getBalance(to);
  const tx = await sender.sendTransaction({ to, value });
  const receipt = await tx.wait();
  const balanceAfter = await provider.getBalance(to);

  console.log("RPC:", RPC_URL);
  console.log("发送方 (Hardhat #0):", sender.address);
  console.log("接收方:", to);
  console.log("金额:", amountEth, "ETH");
  console.log("tx:", receipt?.hash);
  console.log(
    "余额:",
    ethers.formatEther(balanceBefore),
    "→",
    ethers.formatEther(balanceAfter),
    "ETH"
  );
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
