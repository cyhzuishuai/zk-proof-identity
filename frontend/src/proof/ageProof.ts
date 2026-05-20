import { groth16, type Groth16Proof } from "snarkjs";
import { poseidonHash2, poseidonHash4 } from "../zk/poseidon";

const WASM_URL = "/zk/age_over_18.wasm";
const ZKEY_URL = "/zk/age_over_18_final.zkey";
const AGE_TYPE = 1;
const APP_ID = 1001n;
const ACTION_ID = 1n;

export interface AgeProveParams {
  secret: bigint;
  birthDate: bigint;
  credentialId: bigint;
  salt: bigint;
  issuerId: bigint;
  issuedAt: bigint;
  expiresAt: bigint;
  userCommitment: bigint;
  credentialHash: bigint;
  issuerPublicKeyHash: bigint;
  nonce: bigint;
  adultThresholdDate: bigint;
}

export async function buildAgeCircuitInput(p: AgeProveParams) {
  const nh = await poseidonHash4(
    p.secret,
    APP_ID,
    ACTION_ID,
    BigInt(AGE_TYPE)
  );
  const nn = await poseidonHash2(p.nonce, 0n);
  return {
    secret: p.secret.toString(),
    birthDate: p.birthDate.toString(),
    credentialId: p.credentialId.toString(),
    salt: p.salt.toString(),
    issuerId: p.issuerId.toString(),
    issuedAt: p.issuedAt.toString(),
    expiresAt: p.expiresAt.toString(),
    nonce: p.nonce.toString(),
    appId: APP_ID.toString(),
    actionId: ACTION_ID.toString(),
    userCommitment: p.userCommitment.toString(),
    nullifierHash: nh,
    credentialType: String(AGE_TYPE),
    issuerPublicKeyHash: p.issuerPublicKeyHash.toString(),
    nonceHash: nn,
    credentialHash: p.credentialHash.toString(),
    adultThresholdDate: p.adultThresholdDate.toString(),
  };
}

export async function generateAgeProof(input: Record<string, string>) {
  return groth16.fullProve(
    input as unknown as Record<string, string>,
    WASM_URL,
    ZKEY_URL
  );
}

export function proofToCalldata(proof: Groth16Proof) {
  return {
    a: [BigInt(proof.pi_a[0]), BigInt(proof.pi_a[1])] as [bigint, bigint],
    b: [
      [BigInt(proof.pi_b[0][1]), BigInt(proof.pi_b[0][0])],
      [BigInt(proof.pi_b[1][1]), BigInt(proof.pi_b[1][0])],
    ] as [[bigint, bigint], [bigint, bigint]],
    c: [BigInt(proof.pi_c[0]), BigInt(proof.pi_c[1])] as [bigint, bigint],
  };
}
