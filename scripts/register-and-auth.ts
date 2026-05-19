import { ethers } from "hardhat";
import {
  buildCircuitInput,
  generateGroth16Proof,
  proofToCalldata,
  verifyGroth16ProofLocally,
} from "./utils/proof";
import { toBigInt } from "./utils/poseidon";

async function main() {
  const [user] = await ethers.getSigners();
  console.log("演示用户:", user.address);

  const PoseidonT3 = await ethers.getContractFactory("PoseidonT3");
  const poseidon = await PoseidonT3.deploy();
  await poseidon.waitForDeployment();

  const Verifier = await ethers.getContractFactory("Groth16Verifier");
  const verifier = await Verifier.deploy();
  await verifier.waitForDeployment();

  const IdentityAuth = await ethers.getContractFactory("IdentityAuth", {
    libraries: { PoseidonT3: await poseidon.getAddress() },
  });
  const auth = await IdentityAuth.deploy(await verifier.getAddress());
  await auth.waitForDeployment();
  console.log("IdentityAuth 已部署:", await auth.getAddress());

  const secret = toBigInt("10001");
  const salt = toBigInt("20002");

  const input0 = await buildCircuitInput(secret, salt, 0n);
  const commitment = input0.commitment;
  console.log("\n[1] 注册 commitment:", commitment);

  const regTx = await auth.connect(user).register(commitment);
  const regReceipt = await regTx.wait();
  console.log("    注册 Gas:", regReceipt?.gasUsed.toString());

  console.log("\n[2] 合约发放 nonce（无后端）");
  const nonceTx = await auth.connect(user).requestNonce();
  await nonceTx.wait();
  const nonce = await auth.pendingNonce(user.address);
  console.log("    nonce:", nonce.toString());

  console.log("\n[3] 链下生成 proof");
  const circuitInput = await buildCircuitInput(secret, salt, BigInt(nonce));
  const pkg = await generateGroth16Proof(circuitInput);
  const localOk = await verifyGroth16ProofLocally(pkg.proof, pkg.publicSignals);
  console.log("    本地 snarkjs 验证:", localOk);

  const calldata = proofToCalldata(pkg.proof);
  const pub = pkg.publicSignals.map((s) => BigInt(s)) as [bigint, bigint];

  console.log("\n[4] 链上 authenticate");
  const authTx = await auth
    .connect(user)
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
  const authReceipt = await authTx.wait();
  console.log("    认证 Gas:", authReceipt?.gasUsed.toString());
  console.log("\n✓ 全流程成功（无后端）");

  console.log("\n[5] 重放攻击测试：同一 proof 再次提交应失败");
  try {
    await auth
      .connect(user)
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
    console.log("    ✗ 未预期的成功");
  } catch {
    console.log("    ✓ 重放被拒绝（nonce 已使用或无 pending nonce）");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
