import fs from "fs";
import * as snarkjs from "snarkjs";
import {
  computeIssuerPublicKeyHash,
  computeNullifierHash,
  computeNonceHash,
} from "../../shared/credential-crypto";
import {
  CredentialType,
  DEFAULT_ACTION_ID,
  DEFAULT_APP_ID,
} from "../../shared/credential-types";
import { PATHS } from "../constants";

export interface AgeCredentialInput {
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

export async function buildAgeCircuitInput(
  cred: AgeCredentialInput
): Promise<Record<string, string>> {
  const nullifierHash = await computeNullifierHash(
    cred.secret,
    DEFAULT_APP_ID,
    DEFAULT_ACTION_ID,
    CredentialType.AGE_OVER_18
  );
  const nonceHash = await computeNonceHash(cred.nonce);

  return {
    secret: cred.secret.toString(),
    birthDate: cred.birthDate.toString(),
    credentialId: cred.credentialId.toString(),
    salt: cred.salt.toString(),
    issuerId: cred.issuerId.toString(),
    issuedAt: cred.issuedAt.toString(),
    expiresAt: cred.expiresAt.toString(),
    nonce: cred.nonce.toString(),
    appId: DEFAULT_APP_ID.toString(),
    actionId: DEFAULT_ACTION_ID.toString(),
    userCommitment: cred.userCommitment.toString(),
    nullifierHash: nullifierHash.toString(),
    credentialType: String(CredentialType.AGE_OVER_18),
    issuerPublicKeyHash: cred.issuerPublicKeyHash.toString(),
    nonceHash: nonceHash.toString(),
    credentialHash: cred.credentialHash.toString(),
    adultThresholdDate: cred.adultThresholdDate.toString(),
  };
}

export function proofToCalldata(proof: snarkjs.Groth16Proof) {
  return {
    a: [BigInt(proof.pi_a[0]), BigInt(proof.pi_a[1])] as [bigint, bigint],
    b: [
      [BigInt(proof.pi_b[0][1]), BigInt(proof.pi_b[0][0])],
      [BigInt(proof.pi_b[1][1]), BigInt(proof.pi_b[1][0])],
    ] as [[bigint, bigint], [bigint, bigint]],
    c: [BigInt(proof.pi_c[0]), BigInt(proof.pi_c[1])] as [bigint, bigint],
  };
}

export async function generateAgeProof(input: Record<string, string>) {
  if (!fs.existsSync(PATHS.wasm) || !fs.existsSync(PATHS.zkeyFinal)) {
    throw new Error("缺少 wasm/zkey，请运行 npm run circuit:all");
  }
  return snarkjs.groth16.fullProve(input, PATHS.wasm, PATHS.zkeyFinal);
}

export async function resolveIssuerPublicKeyHash(
  issuerId: bigint
): Promise<bigint> {
  return computeIssuerPublicKeyHash(issuerId);
}
