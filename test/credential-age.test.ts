import { expect } from "chai";
import { ethers } from "hardhat";
import fs from "fs";
import path from "path";
import {
  computeCredentialHash,
  computeUserCommitment,
  randomSecret,
} from "../shared/credential-crypto";
import { adultThresholdDate, CredentialType, DEFAULT_ISSUER_ID, buildCredentialTimestamps, unixExpiresInSeconds, unixNowSeconds } from "../shared/credential-types";
import { PATHS } from "../scripts/constants";
import {
  buildAgeCircuitInput,
  generateAgeProof,
  proofToCalldata,
  resolveIssuerPublicKeyHash,
} from "../scripts/utils/proof";

function requireAgeArtifacts() {
  if (
    !fs.existsSync(PATHS.zkeyFinal) ||
    !fs.existsSync(PATHS.verifierSol)
  ) {
    throw new Error("请先运行: npm run circuit:all");
  }
}

async function deployV2System() {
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
  const cv = await CredentialVerifier.deploy(
    await verifier.getAddress(),
    await registry.getAddress()
  );
  await cv.waitForDeployment();

  const issuerHash = await resolveIssuerPublicKeyHash(DEFAULT_ISSUER_ID);
  await registry.addIssuer(
    ethers.zeroPadValue(ethers.toBeHex(issuerHash), 32)
  );

  return { cv, registry, issuerHash };
}

describe("年龄凭证链上验证 (v2)", function () {
  before(function () {
    requireAgeArtifacts();
  });

  it("合法年龄 proof 可通过 CredentialVerifier", async function () {
    const [user] = await ethers.getSigners();
    const { cv } = await deployV2System();

    const secret = randomSecret();
    const userCommitment = await computeUserCommitment(secret);
    const birthDate = 20030812n;
    const threshold = BigInt(adultThresholdDate(new Date("2026-05-20")));
    const credentialId = 1001n;
    const salt = 2002n;
    const { issuedAt, expiresAt } = buildCredentialTimestamps();
    const credentialHash = await computeCredentialHash({
      credentialId,
      credentialType: CredentialType.AGE_OVER_18,
      userCommitment,
      subjectHash: birthDate,
      issuerId: DEFAULT_ISSUER_ID,
      issuedAt: BigInt(issuedAt),
      expiresAt: BigInt(expiresAt),
      salt,
    });
    const issuerPublicKeyHash = await resolveIssuerPublicKeyHash(
      DEFAULT_ISSUER_ID
    );
    const nonce = 555666777888999000111222333444555666777888999000111222333444555n;

    const input = await buildAgeCircuitInput({
      secret,
      birthDate,
      credentialId,
      salt,
      issuerId: DEFAULT_ISSUER_ID,
      issuedAt: BigInt(issuedAt),
      expiresAt: BigInt(expiresAt),
      userCommitment,
      credentialHash,
      issuerPublicKeyHash,
      nonce,
      adultThresholdDate: threshold,
    });

    const { proof, publicSignals } = await generateAgeProof(input);
    const calldata = proofToCalldata(proof);
    const pub = publicSignals.map((s) => BigInt(s)) as [
      bigint,
      bigint,
      bigint,
      bigint,
      bigint,
      bigint,
      bigint,
    ];

    await expect(
      cv.connect(user).verifyCredential(
        [calldata.a[0], calldata.a[1]],
        [
          [calldata.b[0][0], calldata.b[0][1]],
          [calldata.b[1][0], calldata.b[1][1]],
        ],
        [calldata.c[0], calldata.c[1]],
        pub,
        nonce
      )
    ).to.not.be.reverted;
  });

  it("重复 nullifier 应失败", async function () {
    const [user] = await ethers.getSigners();
    const { cv } = await deployV2System();

    const secret = randomSecret();
    const userCommitment = await computeUserCommitment(secret);
    const birthDate = 20000101n;
    const threshold = BigInt(adultThresholdDate());
    const credentialId = 3003n;
    const salt = 4004n;
    const { issuedAt, expiresAt } = buildCredentialTimestamps();
    const credentialHash = await computeCredentialHash({
      credentialId,
      credentialType: CredentialType.AGE_OVER_18,
      userCommitment,
      subjectHash: birthDate,
      issuerId: DEFAULT_ISSUER_ID,
      issuedAt: BigInt(issuedAt),
      expiresAt: BigInt(expiresAt),
      salt,
    });
    const issuerPublicKeyHash = await resolveIssuerPublicKeyHash(
      DEFAULT_ISSUER_ID
    );
    const nonce = 777888999000111222333444555666777888999000111222333444555666n;

    const input = await buildAgeCircuitInput({
      secret,
      birthDate,
      credentialId,
      salt,
      issuerId: DEFAULT_ISSUER_ID,
      issuedAt: BigInt(issuedAt),
      expiresAt: BigInt(expiresAt),
      userCommitment,
      credentialHash,
      issuerPublicKeyHash,
      nonce,
      adultThresholdDate: threshold,
    });

    const { proof, publicSignals } = await generateAgeProof(input);
    const calldata = proofToCalldata(proof);
    const pub = publicSignals.map((s) => BigInt(s)) as [
      bigint,
      bigint,
      bigint,
      bigint,
      bigint,
      bigint,
      bigint,
    ];

    const args = [
      [calldata.a[0], calldata.a[1]],
      [
        [calldata.b[0][0], calldata.b[0][1]],
        [calldata.b[1][0], calldata.b[1][1]],
      ],
      [calldata.c[0], calldata.c[1]],
      pub,
      nonce,
    ] as const;

    await cv.connect(user).verifyCredential(...args);
    await expect(
      cv.connect(user).verifyCredential(...args)
    ).to.be.revertedWithCustomError(cv, "NullifierAlreadyUsed");
  });
});
