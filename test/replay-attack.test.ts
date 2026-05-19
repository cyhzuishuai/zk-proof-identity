import { expect } from "chai";
import { ethers } from "hardhat";
import { buildCircuitInput, generateGroth16Proof, proofToCalldata } from "../scripts/utils/proof";
import {
  authenticateWithProof,
  deployAuthSystem,
  registerUser,
  requireZkArtifacts,
} from "./helpers/zk";

describe("防重放攻击（无后端，链上 nonce）", function () {
  before(function () {
    requireZkArtifacts();
  });

  it("已使用的 nonce 不能再次认证", async function () {
    const [user] = await ethers.getSigners();
    const { auth } = await deployAuthSystem();
    const secret = 7n;
    const salt = 8n;
    await registerUser(auth, user, secret, salt);

    const { nonce, calldata, pub } = await authenticateWithProof(
      auth,
      user,
      secret,
      salt
    );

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
    ).to.be.revertedWithCustomError(auth, "NoPendingNonce");
  });

  it("使用错误 nonce 无法通过认证", async function () {
    const [user] = await ethers.getSigners();
    const { auth } = await deployAuthSystem();
    const secret = 3n;
    const salt = 4n;
    await registerUser(auth, user, secret, salt);

    await auth.connect(user).requestNonce();
    const nonce = await auth.pendingNonce(user.address);

    const wrongNonce = nonce + 1n;
    const input = await buildCircuitInput(secret, salt, wrongNonce);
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
    ).to.be.revertedWithCustomError(auth, "SessionHashMismatch");
  });

  it("篡改 publicSignals 导致验证失败", async function () {
    const [user] = await ethers.getSigners();
    const { auth } = await deployAuthSystem();
    const secret = 5n;
    const salt = 6n;
    await registerUser(auth, user, secret, salt);

    await auth.connect(user).requestNonce();
    const nonce = await auth.pendingNonce(user.address);

    const input = await buildCircuitInput(secret, salt, BigInt(nonce));
    const { proof, publicSignals } = await generateGroth16Proof(input);
    const calldata = proofToCalldata(proof);
    const tamperedPub: [bigint, bigint] = [
      BigInt(publicSignals[0]) + 1n,
      BigInt(publicSignals[1]),
    ];

    await expect(
      auth.connect(user).authenticate(
        [calldata.a[0], calldata.a[1]],
        [
          [calldata.b[0][0], calldata.b[0][1]],
          [calldata.b[1][0], calldata.b[1][1]],
        ],
        [calldata.c[0], calldata.c[1]],
        tamperedPub,
        nonce
      )
    ).to.be.revertedWithCustomError(auth, "CommitmentMismatch");
  });
});
