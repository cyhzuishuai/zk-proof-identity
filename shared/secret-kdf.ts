/** bn128 标量域（与 Circom / circomlibjs 一致） */
export const BN128_FIELD_MODULUS =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;

/** secret = SHA256(phone + "\0" + password) mod FIELD；与 Go auth-service 同算法 */
export async function deriveSecret(
  phone: string,
  password: string
): Promise<bigint> {
  const data = new TextEncoder().encode(`${phone}\0${password}`);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hash = new Uint8Array(hashBuffer);
  let v = 0n;
  for (const b of hash) v = (v << 8n) + BigInt(b);
  v = v % BN128_FIELD_MODULUS;
  if (v === 0n) v = 1n;
  return v;
}
