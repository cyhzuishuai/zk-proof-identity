import { BrowserProvider, type Signer } from "ethers";
import { HARDHAT_CHAIN_ID, HARDHAT_NETWORK } from "./config";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on?: (event: string, handler: (...args: unknown[]) => void) => void;
    };
  }
}

export function hasWallet(): boolean {
  return typeof window.ethereum !== "undefined";
}

export async function connectWallet(): Promise<{
  provider: BrowserProvider;
  signer: Signer;
  address: string;
}> {
  if (!window.ethereum) {
    throw new Error("未检测到 MetaMask 等以太坊钱包");
  }

  const provider = new BrowserProvider(window.ethereum);
  const network = await provider.getNetwork();
  if (Number(network.chainId) !== HARDHAT_CHAIN_ID) {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: HARDHAT_NETWORK.chainId }],
      });
    } catch (e: unknown) {
      const err = e as { code?: number };
      if (err.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [HARDHAT_NETWORK],
        });
      } else {
        throw new Error(
          `请切换到 Hardhat 本地链 (chainId ${HARDHAT_CHAIN_ID})`
        );
      }
    }
  }

  await provider.send("eth_requestAccounts", []);
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  return { provider, signer, address };
}
