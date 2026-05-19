import fs from "fs";
import path from "path";
import { ethers } from "hardhat";
import { ROOT } from "./constants";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("部署账户:", deployer.address);

  const PoseidonT3 = await ethers.getContractFactory("PoseidonT3");
  const poseidon = await PoseidonT3.deploy();
  await poseidon.waitForDeployment();
  const poseidonAddr = await poseidon.getAddress();
  console.log("PoseidonT3:", poseidonAddr);

  const Verifier = await ethers.getContractFactory("Groth16Verifier");
  const verifier = await Verifier.deploy();
  await verifier.waitForDeployment();
  const verifierAddr = await verifier.getAddress();
  console.log("Verifier:", verifierAddr);

  const IdentityAuth = await ethers.getContractFactory("IdentityAuth", {
    libraries: { PoseidonT3: poseidonAddr },
  });
  const auth = await IdentityAuth.deploy(verifierAddr);
  await auth.waitForDeployment();
  const authAddr = await auth.getAddress();
  console.log("IdentityAuth:", authAddr);

  const out = {
    network: (await ethers.provider.getNetwork()).name,
    poseidon: poseidonAddr,
    verifier: verifierAddr,
    identityAuth: authAddr,
    deployedAt: new Date().toISOString(),
  };
  const outPath = path.join(ROOT, "deployments.local.json");
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log("已写入:", outPath);

  const frontendDeploy = path.join(ROOT, "frontend", "public", "deployments.json");
  if (fs.existsSync(path.join(ROOT, "frontend"))) {
    fs.mkdirSync(path.dirname(frontendDeploy), { recursive: true });
    fs.writeFileSync(frontendDeploy, JSON.stringify(out, null, 2));
    console.log("已写入:", frontendDeploy);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
