import { buildPoseidon } from "circomlibjs";

let poseidonInstance: Awaited<ReturnType<typeof buildPoseidon>> | null = null;

export async function getPoseidon() {
  if (!poseidonInstance) {
    poseidonInstance = await buildPoseidon();
  }
  return poseidonInstance;
}

/** 与 Circom Poseidon(2) 一致，返回 BN254 域元素字符串 */
export async function poseidonHash2(a: bigint, b: bigint): Promise<string> {
  const poseidon = await getPoseidon();
  const hash = poseidon([a, b]);
  return poseidon.F.toString(hash);
}

export function toBigInt(value: string | number | bigint): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(value);
  if (value.startsWith("0x")) return BigInt(value);
  return BigInt(value);
}

export async function computeCommitment(secret: bigint, salt: bigint): Promise<string> {
  return poseidonHash2(secret, salt);
}

export async function computeSessionHash(
  commitment: bigint,
  nonce: bigint
): Promise<string> {
  return poseidonHash2(commitment, nonce);
}
