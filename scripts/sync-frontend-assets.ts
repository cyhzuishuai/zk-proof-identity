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
  copyFile(PATHS.wasm, path.join(ZK_PUBLIC, "identity_auth.wasm"));
  copyFile(PATHS.zkeyFinal, path.join(ZK_PUBLIC, "identity_auth_final.zkey"));

  const authArtifact = path.join(
    ROOT,
    "artifacts",
    "contracts",
    "IdentityAuth.sol",
    "IdentityAuth.json"
  );
  if (!fs.existsSync(authArtifact)) {
    console.error("缺少 IdentityAuth artifact，请先运行: npm run compile");
    process.exit(1);
  }

  const artifact = JSON.parse(fs.readFileSync(authArtifact, "utf8"));
  fs.mkdirSync(ABI_OUT, { recursive: true });
  fs.writeFileSync(
    path.join(ABI_OUT, "IdentityAuth.json"),
    JSON.stringify(artifact.abi, null, 2)
  );
  console.log("  ", "frontend/src/abi/IdentityAuth.json");

  const deploymentsLocal = path.join(ROOT, "deployments.local.json");
  const deploymentsOut = path.join(FRONTEND, "public", "deployments.json");
  if (fs.existsSync(deploymentsLocal)) {
    copyFile(deploymentsLocal, deploymentsOut);
  } else {
    const placeholder = {
      network: "localhost",
      identityAuth: "",
      hint: "先运行: npx hardhat node && npm run deploy:local",
    };
    fs.mkdirSync(path.dirname(deploymentsOut), { recursive: true });
    fs.writeFileSync(deploymentsOut, JSON.stringify(placeholder, null, 2));
    console.log("  ", "frontend/public/deployments.json (占位，待部署)");
  }

  console.log("\n完成。可执行: cd frontend && npm run dev");
}

main();
