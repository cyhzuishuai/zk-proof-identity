import fs from "fs";
import path from "path";
import { ethers } from "hardhat";
import { PATHS, ROOT } from "./constants";
import { DEFAULT_ISSUER_ID } from "../shared/credential-types";
import { computeIssuerPublicKeyHash } from "../shared/credential-crypto";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("部署账户:", deployer.address);

  const PoseidonT3 = await ethers.getContractFactory("PoseidonT3");
  const poseidon = await PoseidonT3.deploy();
  await poseidon.waitForDeployment();
  const poseidonAddr = await poseidon.getAddress();

  const Verifier = await ethers.getContractFactory("AgeGroth16Verifier");
  const verifier = await Verifier.deploy();
  await verifier.waitForDeployment();

  const IssuerRegistry = await ethers.getContractFactory("IssuerRegistry");
  const registry = await IssuerRegistry.deploy();
  await registry.waitForDeployment();

  const CredentialVerifier = await ethers.getContractFactory(
    "CredentialVerifier",
    { libraries: { PoseidonT3: poseidonAddr } }
  );
  const credentialVerifier = await CredentialVerifier.deploy(
    await verifier.getAddress(),
    await registry.getAddress()
  );
  await credentialVerifier.waitForDeployment();

  const issuerHash = await computeIssuerPublicKeyHash(DEFAULT_ISSUER_ID);
  await registry.addIssuer(ethers.zeroPadValue(ethers.toBeHex(issuerHash), 32));

  const out = {
    network: (await ethers.provider.getNetwork()).name,
    poseidon: poseidonAddr,
    ageVerifier: await verifier.getAddress(),
    issuerRegistry: await registry.getAddress(),
    credentialVerifier: await credentialVerifier.getAddress(),
    issuerPublicKeyHash: issuerHash.toString(),
    deployedAt: new Date().toISOString(),
  };

  fs.writeFileSync(PATHS.deployments, JSON.stringify(out, null, 2));
  console.log("已写入:", PATHS.deployments);

  const frontendDeploy = path.join(ROOT, "frontend", "public", "deployments.json");
  if (fs.existsSync(path.join(ROOT, "frontend"))) {
    fs.mkdirSync(path.dirname(frontendDeploy), { recursive: true });
    fs.writeFileSync(frontendDeploy, JSON.stringify(out, null, 2));
    console.log("已写入:", frontendDeploy);
  }
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
