/** BN254 标量域（与 Circom / 合约一致） */
export const FIELD_MODULUS =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;

export function toField(value: bigint): bigint {
  const m = value % FIELD_MODULUS;
  return m >= 0n ? m : m + FIELD_MODULUS;
}

export function randomFieldElement(): bigint {
  const bytes = new Uint8Array(31);
  crypto.getRandomValues(bytes);
  let v = 0n;
  for (const b of bytes) v = (v << 8n) + BigInt(b);
  return toField(v + 1n);
}
