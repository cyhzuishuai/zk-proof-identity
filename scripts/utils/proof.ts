import fs from "fs";
import path from "path";
import * as snarkjs from "snarkjs";
import { PATHS } from "../constants";
import {
  computeCommitment,
  computeSessionHash,
  toBigInt,
} from "./poseidon";

export interface CircuitInput {
  secret: string;
  salt: string;
  nonce: string;
  commitment: string;
  sessionHash: string;
}

export interface ProofPackage {
  proof: snarkjs.Groth16Proof;
  publicSignals: string[];
}

export async function buildCircuitInput(
  secret: bigint,
  salt: bigint,
  nonce: bigint
): Promise<CircuitInput> {
  const commitment = await computeCommitment(secret, salt);
  const sessionHash = await computeSessionHash(toBigInt(commitment), nonce);
  return {
    secret: secret.toString(),
    salt: salt.toString(),
    nonce: nonce.toString(),
    commitment,
    sessionHash,
  };
}

export async function generateGroth16Proof(
  input: CircuitInput
): Promise<ProofPackage> {
  if (!fs.existsSync(PATHS.wasm) || !fs.existsSync(PATHS.zkeyFinal)) {
    throw new Error(
      "缺少 wasm 或 zkey，请先运行: npm run circuit:all"
    );
  }

  const startWitness = Date.now();
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    input,
    PATHS.wasm,
    PATHS.zkeyFinal
  );
  const witnessMs = Date.now() - startWitness;

  console.log(`  witness + proof 耗时: ${witnessMs} ms`);
  return { proof, publicSignals };
}

export async function verifyGroth16ProofLocally(
  proof: snarkjs.Groth16Proof,
  publicSignals: string[]
): Promise<boolean> {
  const vkey = JSON.parse(fs.readFileSync(PATHS.vkey, "utf8"));
  return snarkjs.groth16.verify(vkey, publicSignals, proof);
}

/** 将 snarkjs proof 转为合约 calldata 格式 */
export function proofToCalldata(proof: snarkjs.Groth16Proof) {
  return {
    a: [proof.pi_a[0], proof.pi_a[1]] as [bigint, bigint],
    b: [
      [proof.pi_b[0][1], proof.pi_b[0][0]],
      [proof.pi_b[1][1], proof.pi_b[1][0]],
    ] as [[bigint, bigint], [bigint, bigint]],
    c: [proof.pi_c[0], proof.pi_c[1]] as [bigint, bigint],
  };
}

export function saveProofArtifacts(
  dir: string,
  label: string,
  pkg: ProofPackage
): void {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, `${label}.proof.json`),
    JSON.stringify(pkg.proof, null, 2)
  );
  fs.writeFileSync(
    path.join(dir, `${label}.public.json`),
    JSON.stringify(pkg.publicSignals, null, 2)
  );
}
