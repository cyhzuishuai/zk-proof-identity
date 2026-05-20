import fs from "fs";
import { ethers } from "hardhat";
import {
  computeCredentialHash,
  computeUserCommitment,
  randomSecret,
} from "../shared/credential-crypto";
import {
  adultThresholdDate,
  buildCredentialTimestamps,
  CredentialType,
  DEFAULT_ISSUER_ID,
} from "../shared/credential-types";
import {
  buildAgeCircuitInput,
  generateAgeProof,
  proofToCalldata,
  resolveIssuerPublicKeyHash,
} from "./utils/proof";
import { PATHS } from "./constants";

async function main() {
  const deploy = JSON.parse(fs.readFileSync(PATHS.deployments, "utf8"));
  const [user] = await ethers.getSigners();

  const secret = randomSecret();
  const userCommitment = await computeUserCommitment(secret);
  const birthDate = 20030812n;
  const threshold = BigInt(adultThresholdDate(new Date("2026-05-20")));
  const credentialId = 999001n;
  const salt = 888002n;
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
  const issuerPublicKeyHash = await resolveIssuerPublicKeyHash(DEFAULT_ISSUER_ID);
  const nonce =
    1234567890123456789012345678901234567890123456789012345678901234n;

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

  console.log("生成年龄 proof …");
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

  const cv = await ethers.getContractAt(
    "CredentialVerifier",
    deploy.credentialVerifier
  );

  console.log("链上 verifyCredential …");
  const tx = await cv.connect(user).verifyCredential(
    [calldata.a[0], calldata.a[1]],
    [
      [calldata.b[0][0], calldata.b[0][1]],
      [calldata.b[1][0], calldata.b[1][1]],
    ],
    [calldata.c[0], calldata.c[1]],
    pub,
    nonce
  );
  const receipt = await tx.wait();
  console.log("✓ 年龄凭证认证成功 Gas:", receipt?.gasUsed.toString());
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
