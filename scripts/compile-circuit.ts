import { execSync } from "child_process";
import fs from "fs";
import path from "path";
import { PATHS, ROOT } from "./constants";

const SHELL = process.env.ComSpec ?? "/bin/sh";

function run(cmd: string) {
  console.log(">", cmd);
  execSync(cmd, { stdio: "inherit", cwd: ROOT, shell: SHELL });
}

function hasCircom(): boolean {
  try {
    execSync("circom --version", { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

function compileWithDocker(circuitRel: string, buildRel: string, libRel: string) {
  const dockerCmd = [
    "docker run --rm",
    `-v "${ROOT}:/app"`,
    "-w /app",
    "iden3/circom:latest",
    "circom",
    circuitRel,
    "--r1cs",
    "--wasm",
    "--sym",
    "-o",
    buildRel,
    "-l",
    libRel,
  ].join(" ");
  run(dockerCmd);
}

function main() {
  fs.mkdirSync(PATHS.buildDir, { recursive: true });
  const circuitRel = "circuits/identity_auth.circom";
  const buildRel = "build";
  const libRel = "node_modules";

  if (hasCircom()) {
    const baseArgs = [
      `"${PATHS.circuit}"`,
      "--r1cs",
      "--wasm",
      "--sym",
      "-o",
      `"${PATHS.buildDir}"`,
      "-l",
      `"${path.join(ROOT, "node_modules")}"`,
    ].join(" ");
    run(`circom ${baseArgs}`);
  } else {
    console.log("未检测到本地 circom，使用 Docker iden3/circom...");
    compileWithDocker(circuitRel, buildRel, libRel);
  }

  if (!fs.existsSync(PATHS.r1cs)) {
    throw new Error(
      "编译失败：请安装 circom 或启用 Docker 后重试"
    );
  }

  console.log("\n电路编译完成:");
  console.log("  R1CS:", PATHS.r1cs);
  console.log("  WASM:", PATHS.wasm);
}

main();
