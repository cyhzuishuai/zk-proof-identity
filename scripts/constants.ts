import path from "path";

export const ROOT = path.resolve(__dirname, "..");

export const PATHS = {
  circuit: path.join(ROOT, "circuits", "identity_auth.circom"),
  circuitName: "identity_auth",
  buildDir: path.join(ROOT, "build"),
  zkeyDir: path.join(ROOT, "zkey"),
  contractsDir: path.join(ROOT, "contracts"),
  r1cs: path.join(ROOT, "build", "identity_auth.r1cs"),
  wasm: path.join(ROOT, "build", "identity_auth_js", "identity_auth.wasm"),
  wasmDir: path.join(ROOT, "build", "identity_auth_js"),
  witnessGen: path.join(ROOT, "build", "identity_auth_js", "generate_witness.js"),
  witness: path.join(ROOT, "build", "witness.wtns"),
  zkey0: path.join(ROOT, "zkey", "identity_auth_0000.zkey"),
  zkeyFinal: path.join(ROOT, "zkey", "identity_auth_final.zkey"),
  vkey: path.join(ROOT, "zkey", "verification_key.json"),
  ptau: path.join(ROOT, "build", "pot12_final.ptau"),
  ptauUrl:
    "https://storage.googleapis.com/zkevm/ptau/powersOfTau28_hez_final_12.ptau",
  verifierSol: path.join(ROOT, "contracts", "Verifier.sol"),
  inputExample: path.join(ROOT, "circuits", "input.example.json"),
};
