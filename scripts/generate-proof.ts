import {
  buildCircuitInput,
  generateGroth16Proof,
  saveProofArtifacts,
  verifyGroth16ProofLocally,
} from "./utils/proof";
import { toBigInt } from "./utils/poseidon";
import { PATHS, ROOT } from "./constants";
import path from "path";

async function main() {
  const secret = toBigInt(
    process.env.SECRET ??
      "1234567890123456789012345678901234567890123456789012345678901234"
  );
  const salt = toBigInt(
    process.env.SALT ??
      "9876543210987654321098765432109876543210987654321098765432109876"
  );
  const nonce = toBigInt(
    process.env.NONCE ??
      "1111111111111111111111111111111111111111111111111111111111111111"
  );

  console.log("生成电路输入...");
  const input = await buildCircuitInput(secret, salt, nonce);
  console.log("  commitment:", input.commitment);
  console.log("  sessionHash:", input.sessionHash);

  const pkg = await generateGroth16Proof(input);
  const ok = await verifyGroth16ProofLocally(pkg.proof, pkg.publicSignals);
  console.log("本地验证:", ok ? "通过" : "失败");

  const outDir = path.join(ROOT, "build", "proofs");
  saveProofArtifacts(outDir, "sample", pkg);
  console.log("证明已保存到:", outDir);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
