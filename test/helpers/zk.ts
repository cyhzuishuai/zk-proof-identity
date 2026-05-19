import fs from "fs";
import { ethers } from "hardhat";
import { PATHS } from "../../scripts/constants";
import {
  buildCircuitInput,
  generateGroth16Proof,
  proofToCalldata,
} from "../../scripts/utils/proof";

export function requireZkArtifacts(): void {
  if (!fs.existsSync(PATHS.zkeyFinal) || !fs.existsSync(PATHS.verifierSol)) {
    throw new Error(
      "缺少 zkey 或 Verifier.sol，请先执行: npm run circuit:all"
    );
  }
}

export async function deployAuthSystem() {
  const PoseidonT3 = await ethers.getContractFactory("PoseidonT3");
  const poseidon = await PoseidonT3.deploy();
  await poseidon.waitForDeployment();
  const poseidonAddr = await poseidon.getAddress();

  const Verifier = await ethers.getContractFactory("Groth16Verifier");
  const verifier = await Verifier.deploy();
  await verifier.waitForDeployment();

  const IdentityAuth = await ethers.getContractFactory("IdentityAuth", {
    libraries: { PoseidonT3: poseidonAddr },
  });
  const auth = await IdentityAuth.deploy(await verifier.getAddress());
  await auth.waitForDeployment();

  return { verifier, auth, poseidon };
}

export async function registerUser(
  auth: Awaited<ReturnType<typeof deployAuthSystem>>["auth"],
  user: { address: string },
  secret: bigint,
  salt: bigint
) {
  const { commitment } = await buildCircuitInput(secret, salt, 0n);
  await auth.connect(await ethers.getSigner(user.address)).register(commitment);
  return { commitment: BigInt(commitment), secret, salt };
}

export async function authenticateWithProof(
  auth: Awaited<ReturnType<typeof deployAuthSystem>>["auth"],
  userSigner: Awaited<ReturnType<typeof ethers.getSigners>>[0],
  secret: bigint,
  salt: bigint
) {
  await auth.connect(userSigner).requestNonce();
  const nonce = await auth.pendingNonce(userSigner.address);

  const input = await buildCircuitInput(secret, salt, BigInt(nonce));
  const { proof, publicSignals } = await generateGroth16Proof(input);
  const calldata = proofToCalldata(proof);
  const pub = publicSignals.map((s) => BigInt(s)) as [bigint, bigint];

  await auth
    .connect(userSigner)
    .authenticate(
      [calldata.a[0], calldata.a[1]],
      [
        [calldata.b[0][0], calldata.b[0][1]],
        [calldata.b[1][0], calldata.b[1][1]],
      ],
      [calldata.c[0], calldata.c[1]],
      pub,
      nonce
    );

  return { nonce, publicSignals, calldata, pub };
}
