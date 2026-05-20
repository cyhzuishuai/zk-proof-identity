import path from "path";

export const ROOT = path.resolve(__dirname, "..");

export const PATHS = {
  circuit: path.join(ROOT, "circuits", "age", "age_over_18.circom"),
  circuitName: "age_over_18",
  buildDir: path.join(ROOT, "build"),
  zkeyDir: path.join(ROOT, "zkey"),
  contractsDir: path.join(ROOT, "contracts"),
  r1cs: path.join(ROOT, "build", "age_over_18.r1cs"),
  wasm: path.join(ROOT, "build", "age_over_18_js", "age_over_18.wasm"),
  zkey0: path.join(ROOT, "zkey", "age_over_18_0000.zkey"),
  zkeyFinal: path.join(ROOT, "zkey", "age_over_18_final.zkey"),
  vkey: path.join(ROOT, "zkey", "age_over_18_verification_key.json"),
  ptau: path.join(ROOT, "build", "pot12_final.ptau"),
  ptauUrl:
    "https://storage.googleapis.com/zkevm/ptau/powersOfTau28_hez_final_12.ptau",
  verifierSol: path.join(ROOT, "contracts", "verifiers", "AgeVerifier.sol"),
  deployments: path.join(ROOT, "deployments.local.json"),
};
