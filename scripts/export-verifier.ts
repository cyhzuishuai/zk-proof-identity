import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import { PATHS, ROOT } from "./constants";

function main() {
  if (!fs.existsSync(PATHS.zkeyFinal)) {
    throw new Error("请先运行: npm run circuit:setup");
  }
  fs.mkdirSync(path.dirname(PATHS.verifierSol), { recursive: true });
  const cmd = `npx snarkjs zkey export solidityverifier "${PATHS.zkeyFinal}" "${PATHS.verifierSol}"`;
  console.log(">", cmd);
  execSync(cmd, {
    stdio: "inherit",
    cwd: ROOT,
    shell: process.env.ComSpec ?? "/bin/sh",
  });
  let sol = fs.readFileSync(PATHS.verifierSol, "utf8");
  sol = sol.replace("contract Groth16Verifier", "contract AgeGroth16Verifier");
  fs.writeFileSync(PATHS.verifierSol, sol);
  console.log("Verifier 已导出:", PATHS.verifierSol);
}

main();
