import { expect } from "chai";
import { ethers } from "hardhat";
import { buildCircuitInput, generateGroth16Proof, proofToCalldata } from "../scripts/utils/proof";
import {
  authenticateWithProof,
  deployAuthSystem,
  registerUser,
  requireZkArtifacts,
} from "./helpers/zk";

describe("IdentityAuth 合约（无后端）", function () {
  before(function () {
    requireZkArtifacts();
  });

  it("用户可以注册 commitment 并成功认证", async function () {
    const [user] = await ethers.getSigners();
    const { auth } = await deployAuthSystem();
    const secret = 42n;
    const salt = 99n;

    await registerUser(auth, user, secret, salt);
    await expect(authenticateWithProof(auth, user, secret, salt)).to.not.be
      .reverted;
  });

  it("未注册用户不能认证", async function () {
    const [, stranger] = await ethers.getSigners();
    const { auth } = await deployAuthSystem();

    await expect(auth.connect(stranger).requestNonce()).to.be.revertedWithCustomError(
      auth,
      "NotRegistered"
    );
  });

  it("错误 secret 导致证明验证失败", async function () {
    const [user] = await ethers.getSigners();
    const { auth } = await deployAuthSystem();
    const secret = 1n;
    const salt = 2n;
    await registerUser(auth, user, secret, salt);

    const wrongSecret = 999n;
    await auth.connect(user).requestNonce();
    const nonce = await auth.pendingNonce(user.address);

    const input = await buildCircuitInput(wrongSecret, salt, BigInt(nonce));
    const { proof, publicSignals } = await generateGroth16Proof(input);
    const calldata = proofToCalldata(proof);
    const pub = publicSignals.map((s) => BigInt(s)) as [bigint, bigint];

    await expect(
      auth.connect(user).authenticate(
        [calldata.a[0], calldata.a[1]],
        [
          [calldata.b[0][0], calldata.b[0][1]],
          [calldata.b[1][0], calldata.b[1][1]],
        ],
        [calldata.c[0], calldata.c[1]],
        pub,
        nonce
      )
    ).to.be.revertedWithCustomError(auth, "CommitmentMismatch");
  });

  it("错误 salt 导致证明验证失败", async function () {
    const [user] = await ethers.getSigners();
    const { auth } = await deployAuthSystem();
    const secret = 11n;
    const salt = 22n;
    await registerUser(auth, user, secret, salt);

    await auth.connect(user).requestNonce();
    const nonce = await auth.pendingNonce(user.address);

    const input = await buildCircuitInput(secret, 3333n, BigInt(nonce));
    const { proof, publicSignals } = await generateGroth16Proof(input);
    const calldata = proofToCalldata(proof);
    const pub = publicSignals.map((s) => BigInt(s)) as [bigint, bigint];

    await expect(
      auth.connect(user).authenticate(
        [calldata.a[0], calldata.a[1]],
        [
          [calldata.b[0][0], calldata.b[0][1]],
          [calldata.b[1][0], calldata.b[1][1]],
        ],
        [calldata.c[0], calldata.c[1]],
        pub,
        nonce
      )
    ).to.be.revertedWithCustomError(auth, "CommitmentMismatch");
  });
});
