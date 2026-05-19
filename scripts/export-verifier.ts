import { execSync } from "child_process";
import fs from "fs";
import { PATHS, ROOT } from "./constants";

function main() {
  if (!fs.existsSync(PATHS.zkeyFinal)) {
    throw new Error("请先运行: npm run circuit:setup");
  }

  const cmd = `npx snarkjs zkey export solidityverifier "${PATHS.zkeyFinal}" "${PATHS.verifierSol}"`;
  console.log(">", cmd);
  execSync(cmd, {
    stdio: "inherit",
    cwd: ROOT,
    shell: process.env.ComSpec ?? "/bin/sh",
  });

  console.log("\nVerifier 已导出:", PATHS.verifierSol);
  console.log("请运行: npm run compile");
}

main();
