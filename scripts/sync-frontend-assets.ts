import fs from "fs";
import path from "path";
import { PATHS, ROOT } from "./constants";

const FRONTEND = path.join(ROOT, "frontend");
const ZK_PUBLIC = path.join(FRONTEND, "public", "zk");
const ABI_OUT = path.join(FRONTEND, "src", "abi");

function copyFile(src: string, dest: string) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  console.log("  ", path.relative(ROOT, dest));
}

function main() {
  if (!fs.existsSync(PATHS.wasm) || !fs.existsSync(PATHS.zkeyFinal)) {
    console.error("缺少 wasm/zkey，请先运行: npm run circuit:all");
    process.exit(1);
  }

  console.log("同步 ZK 资源到 frontend/public/zk/ ...");
  copyFile(PATHS.wasm, path.join(ZK_PUBLIC, "age_over_18.wasm"));
  copyFile(PATHS.zkeyFinal, path.join(ZK_PUBLIC, "age_over_18_final.zkey"));

  const cvArtifact = path.join(
    ROOT,
    "artifacts",
    "contracts",
    "CredentialVerifier.sol",
    "CredentialVerifier.json"
  );
  if (fs.existsSync(cvArtifact)) {
    fs.mkdirSync(ABI_OUT, { recursive: true });
    const cvAbi = JSON.parse(fs.readFileSync(cvArtifact, "utf8"));
    fs.writeFileSync(
      path.join(ABI_OUT, "CredentialVerifier.json"),
      JSON.stringify(cvAbi.abi, null, 2)
    );
    console.log("  ", "frontend/src/abi/CredentialVerifier.json");
  }

  const deploymentsOut = path.join(FRONTEND, "public", "deployments.json");
  if (fs.existsSync(PATHS.deployments)) {
    copyFile(PATHS.deployments, deploymentsOut);
  } else {
    fs.mkdirSync(path.dirname(deploymentsOut), { recursive: true });
    fs.writeFileSync(
      deploymentsOut,
      JSON.stringify(
        {
          network: "localhost",
          credentialVerifier: "",
          hint: "先运行: npx hardhat node && npm run deploy:local",
        },
        null,
        2
      )
    );
    console.log("  ", "frontend/public/deployments.json (占位)");
  }

  console.log("\n完成。验证端: npm run verify:dev (:5174)");
}

main();
