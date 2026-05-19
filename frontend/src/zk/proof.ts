import { groth16, type Groth16Proof } from "snarkjs";
import { computeCommitment, computeSessionHash } from "./poseidon";

const WASM_URL = "/zk/identity_auth.wasm";
const ZKEY_URL = "/zk/identity_auth_final.zkey";

export interface CircuitInput {
  secret: string;
  salt: string;
  nonce: string;
  commitment: string;
  sessionHash: string;
}

export async function buildCircuitInput(
  secret: bigint,
  salt: bigint,
  nonce: bigint
): Promise<CircuitInput> {
  const commitment = await computeCommitment(secret, salt);
  const sessionHash = await computeSessionHash(BigInt(commitment), nonce);
  return {
    secret: secret.toString(),
    salt: salt.toString(),
    nonce: nonce.toString(),
    commitment,
    sessionHash,
  };
}

export async function generateGroth16Proof(input: CircuitInput) {
  const t0 = performance.now();
  const { proof, publicSignals } = await groth16.fullProve(
    input as unknown as Record<string, string>,
    WASM_URL,
    ZKEY_URL
  );
  const ms = Math.round(performance.now() - t0);
  return { proof, publicSignals, ms };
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
