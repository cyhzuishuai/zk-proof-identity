import { buildPoseidon } from "circomlibjs";

let poseidonInstance: Awaited<ReturnType<typeof buildPoseidon>> | null = null;

async function getPoseidon() {
  if (!poseidonInstance) {
    poseidonInstance = await buildPoseidon();
  }
  return poseidonInstance;
}

export async function poseidonHash2(a: bigint, b: bigint): Promise<string> {
  const poseidon = await getPoseidon();
  const hash = poseidon([a, b]);
  return poseidon.F.toString(hash);
}

export async function poseidonHash4(
  a: bigint,
  b: bigint,
  c: bigint,
  d: bigint
): Promise<string> {
  const poseidon = await getPoseidon();
  const hash = poseidon([a, b, c, d]);
  return poseidon.F.toString(hash);
}

export async function computeCommitment(
  secret: bigint,
  salt: bigint
): Promise<string> {
  return poseidonHash2(secret, salt);
}

export async function computeSessionHash(
  commitment: bigint,
  nonce: bigint
): Promise<string> {
  return poseidonHash2(commitment, nonce);
}
