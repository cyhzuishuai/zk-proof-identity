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
  credentialVerifier?: string;
  ageVerifier?: string;
  issuerRegistry?: string;
  poseidon?: string;
  issuerPublicKeyHash?: string;
  /** @deprecated v1 */
  identityAuth?: string;
  hint?: string;
}

export async function loadDeployments(): Promise<Deployments> {
  const envAddr = import.meta.env.VITE_CREDENTIAL_VERIFIER;
  if (envAddr) {
    return { network: "env", credentialVerifier: envAddr };
  }
  const res = await fetch("/deployments.json");
  if (!res.ok) throw new Error("无法加载 deployments.json");
  const data = (await res.json()) as Deployments;
  if (!data.credentialVerifier && data.identityAuth) {
    throw new Error(
      "deployments.json 为 v1 格式，请运行: npx hardhat node && npm run deploy:local && npm run verify:sync"
    );
  }
  return data;
}
