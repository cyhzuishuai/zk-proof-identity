import { execSync } from "child_process";
import fs from "fs";
import { downloadPtau } from "./utils/ptau";
import { PATHS, ROOT } from "./constants";

const SHELL = process.env.ComSpec ?? "/bin/sh";

function run(cmd: string) {
  console.log(">", cmd);
  execSync(cmd, { stdio: "inherit", cwd: ROOT, shell: SHELL });
}

async function main() {
  if (!fs.existsSync(PATHS.r1cs)) {
    throw new Error("请先运行: npm run circuit:compile");
  }
  fs.mkdirSync(PATHS.zkeyDir, { recursive: true });
  await downloadPtau();

  run(
    `npx snarkjs groth16 setup "${PATHS.r1cs}" "${PATHS.ptau}" "${PATHS.zkey0}"`
  );
  const entropy = `age-${Date.now()}-${Math.random()}`;
  run(
    `npx snarkjs zkey contribute "${PATHS.zkey0}" "${PATHS.zkeyFinal}" --name="dev" -v -e="${entropy}"`
  );
  run(
    `npx snarkjs zkey export verificationkey "${PATHS.zkeyFinal}" "${PATHS.vkey}"`
  );
  console.log("Groth16 setup 完成:", PATHS.zkeyFinal);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
