import { buildPoseidon } from "circomlibjs";
import { CredentialType } from "./credential-types";

let poseidon: Awaited<ReturnType<typeof buildPoseidon>> | null = null;

async function p() {
  if (!poseidon) poseidon = await buildPoseidon();
  return poseidon;
}

export async function poseidonHash(inputs: bigint[]): Promise<bigint> {
  const P = await p();
  const h = P(inputs);
  return BigInt(P.F.toString(h));
}

/** userCommitment = Poseidon(secret, 0) — 与电路 Poseidon(2) 一致 */
export async function computeUserCommitment(secret: bigint): Promise<bigint> {
  return poseidonHash([secret, 0n]);
}

/** 年龄凭证 subjectHash：MVP 直接用 birthDate 域元素 */
export async function computeAgeSubjectHash(birthDate: bigint): Promise<bigint> {
  return birthDate;
}

/**
 * credentialHash = Poseidon(
 *   credentialId, credentialType, userCommitment, subjectHash,
 *   issuerId, issuedAt, expiresAt, salt
 * )
 */
export async function computeCredentialHash(fields: {
  credentialId: bigint;
  credentialType: CredentialType;
  userCommitment: bigint;
  subjectHash: bigint;
  issuerId: bigint;
  issuedAt: bigint;
  expiresAt: bigint;
  salt: bigint;
}): Promise<bigint> {
  return poseidonHash([
    fields.credentialId,
    BigInt(fields.credentialType),
    fields.userCommitment,
    fields.subjectHash,
    fields.issuerId,
    fields.issuedAt,
    fields.expiresAt,
    fields.salt,
  ]);
}

export async function computeNullifierHash(
  secret: bigint,
  appId: bigint,
  actionId: bigint,
  credentialType: CredentialType
): Promise<bigint> {
  return poseidonHash([
    secret,
    appId,
    actionId,
    BigInt(credentialType),
  ]);
}

export async function computeNonceHash(nonce: bigint): Promise<bigint> {
  return poseidonHash([nonce, 0n]);
}

/** issuerPublicKeyHash = Poseidon(issuerId, 0) */
export async function computeIssuerPublicKeyHash(
  issuerId: bigint
): Promise<bigint> {
  return poseidonHash([issuerId, 0n]);
}

export function randomSecret(): bigint {
  const buf = new Uint8Array(31);
  crypto.getRandomValues(buf);
  let v = 0n;
  for (const b of buf) v = (v << 8n) + BigInt(b);
  return v + 1n;
}

export function randomSalt(): bigint {
  return randomSecret();
}

export function randomCredentialId(): bigint {
  return randomSecret();
}
