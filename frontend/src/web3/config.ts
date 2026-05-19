export const HARDHAT_CHAIN_ID = 31337;

export const DEFAULT_RPC = "http://127.0.0.1:8545";

export const HARDHAT_NETWORK = {
  chainId: `0x${HARDHAT_CHAIN_ID.toString(16)}`,
  chainName: "Hardhat Local",
  nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
  rpcUrls: [DEFAULT_RPC],
};

export interface Deployments {
  network?: string;
  identityAuth?: string;
  hint?: string;
}

export async function loadDeployments(): Promise<Deployments> {
  const envAddr = import.meta.env.VITE_AUTH_ADDRESS;
  if (envAddr) {
    return { network: "env", identityAuth: envAddr };
  }
  const res = await fetch("/deployments.json");
  if (!res.ok) throw new Error("无法加载 deployments.json");
  return res.json() as Promise<Deployments>;
}
