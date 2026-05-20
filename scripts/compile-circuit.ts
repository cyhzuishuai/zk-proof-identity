import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import { PATHS, ROOT } from "./constants";

const SHELL = process.env.ComSpec ?? "/bin/sh";

function run(cmd: string) {
  console.log(">", cmd);
  execSync(cmd, { stdio: "inherit", cwd: ROOT, shell: SHELL });
}

function main() {
  fs.mkdirSync(PATHS.buildDir, { recursive: true });
  run(
    `circom "${PATHS.circuit}" --r1cs --wasm --sym -o "${PATHS.buildDir}" -l "${path.join(ROOT, "node_modules")}"`
  );
  if (!fs.existsSync(PATHS.r1cs)) throw new Error("电路编译失败");
  console.log("编译完成:", PATHS.wasm);
}

main();
