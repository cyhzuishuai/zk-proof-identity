/**
 * 年龄凭证（>18 岁）端到端自测脚本
 *
 * 流程：签发（expiresAt = 签发时刻 + 1h）→ Groth16 proof → 链上 verifyCredential
 *
 * 用法：
 *   npm run test:age-flow              # Hardhat 内置链（自动部署）
 *   npm run test:age-flow -- --network localhost  # 需先 deploy:local
 */
import { ethers } from "hardhat";
import fs from "fs";
import {
  computeCredentialHash,
  computeUserCommitment,
  randomCredentialId,
  randomSalt,
  randomSecret,
} from "../shared/credential-crypto";
import {
  adultThresholdDate,
  buildCredentialTimestamps,
  CredentialType,
  CREDENTIAL_TTL_SECONDS,
  DEFAULT_ISSUER_ID,
  isCredentialExpired,
  unixNowSeconds,
} from "../shared/credential-types";
import { PATHS } from "./constants";
import {
  buildAgeCircuitInput,
  generateAgeProof,
  proofToCalldata,
  resolveIssuerPublicKeyHash,
} from "./utils/proof";

const ADULT_BIRTH_DATE = 20030812; // 2003-08-12，满足 >18 岁
const MINOR_BIRTH_DATE = 20150101; // 未满 18 岁

type PubSignals = [
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
  bigint,
];

async function deploySystem() {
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

  return { cv, issuerHash };
}

async function issueAgeCredentialOnChain(params: {
  secret: bigint;
  birthDate: number;
  issuedAt?: number;
  expiresAt?: number;
}) {
  const threshold = adultThresholdDate();
  if (params.birthDate > threshold) {
    throw new Error(
      `签发拒绝：birthDate=${params.birthDate} 未满 18 岁（阈值 ${threshold}）`
    );
  }

  const userCommitment = await computeUserCommitment(params.secret);
  const credentialId = randomCredentialId();
  const salt = randomSalt();

  let issuedAt: number;
  let expiresAt: number;
  if (params.issuedAt !== undefined && params.expiresAt !== undefined) {
    issuedAt = params.issuedAt;
    expiresAt = params.expiresAt;
  } else if (params.issuedAt !== undefined) {
    issuedAt = params.issuedAt;
    expiresAt = issuedAt + CREDENTIAL_TTL_SECONDS;
  } else {
    ({ issuedAt, expiresAt } = buildCredentialTimestamps());
  }

  if (expiresAt <= issuedAt) {
    throw new Error("expiresAt 必须晚于 issuedAt");
  }

  const credentialHash = await computeCredentialHash({
    credentialId,
    credentialType: CredentialType.AGE_OVER_18,
    userCommitment,
    subjectHash: BigInt(params.birthDate),
    issuerId: DEFAULT_ISSUER_ID,
    issuedAt: BigInt(issuedAt),
    expiresAt: BigInt(expiresAt),
    salt,
  });

  const issuerPublicKeyHash = await resolveIssuerPublicKeyHash(DEFAULT_ISSUER_ID);

  return {
    secret: params.secret,
    birthDate: BigInt(params.birthDate),
    credentialId,
    salt,
    issuedAt: BigInt(issuedAt),
    expiresAt: BigInt(expiresAt),
    userCommitment,
    credentialHash,
    issuerPublicKeyHash,
    adultThresholdDate: BigInt(threshold),
  };
}

async function proveAndVerify(
  cv: Awaited<ReturnType<typeof deploySystem>>["cv"],
  user: Awaited<ReturnType<typeof ethers.getSigners>>[0],
  cred: Awaited<ReturnType<typeof issueAgeCredentialOnChain>>,
  nonce: bigint
) {
  if (isCredentialExpired(Number(cred.expiresAt))) {
    throw new Error(
      `凭证已过期：expiresAt=${cred.expiresAt}，当前=${unixNowSeconds()}`
    );
  }

  const input = await buildAgeCircuitInput({
    secret: cred.secret,
    birthDate: cred.birthDate,
    credentialId: cred.credentialId,
    salt: cred.salt,
    issuerId: DEFAULT_ISSUER_ID,
    issuedAt: cred.issuedAt,
    expiresAt: cred.expiresAt,
    userCommitment: cred.userCommitment,
    credentialHash: cred.credentialHash,
    issuerPublicKeyHash: cred.issuerPublicKeyHash,
    nonce,
    adultThresholdDate: cred.adultThresholdDate,
  });

  const { proof, publicSignals } = await generateAgeProof(input);
  const calldata = proofToCalldata(proof);
  const pub = publicSignals.map((s) => BigInt(s)) as PubSignals;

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
  return tx.wait();
}

async function loadDeployedCv() {
  if (!fs.existsSync(PATHS.deployments)) {
    throw new Error("未找到 deployments.local.json，请先 npm run deploy:local");
  }
  const deploy = JSON.parse(fs.readFileSync(PATHS.deployments, "utf8"));
  return ethers.getContractAt("CredentialVerifier", deploy.credentialVerifier);
}

async function main() {
  if (!fs.existsSync(PATHS.wasm) || !fs.existsSync(PATHS.zkeyFinal)) {
    throw new Error("缺少 wasm/zkey，请先 npm run circuit:all");
  }

  const [user] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();
  console.log("网络:", network.name, "chainId:", network.chainId.toString());
  console.log("测试账户:", user.address);
  console.log("凭证有效期:", CREDENTIAL_TTL_SECONDS, "秒（1 小时）\n");

  let cv: Awaited<ReturnType<typeof deploySystem>>["cv"];
  const deployFile = fs.existsSync(PATHS.deployments)
    ? JSON.parse(fs.readFileSync(PATHS.deployments, "utf8"))
    : null;
  const hasCv =
    deployFile?.credentialVerifier &&
    typeof deployFile.credentialVerifier === "string";

  if (hasCv && network.chainId !== 31337n) {
    console.log("[1] 使用已部署 CredentialVerifier …");
    cv = await loadDeployedCv();
  } else if (hasCv && network.chainId === 31337n) {
    // Hardhat 内置链与 localhost 部署地址不通用，仍重新部署
    console.log("[1] Hardhat 内置链：部署合约 …");
    ({ cv } = await deploySystem());
  } else {
    console.log("[1] 部署合约 …");
    ({ cv } = await deploySystem());
  }
  console.log("    CredentialVerifier:", await cv.getAddress());

  // --- 用例 A：成年用户，凭证 1h 内有效 ---
  console.log("\n[2] 签发年龄凭证（birthDate=20030812，TTL=1h）…");
  const secret = randomSecret();
  const cred = await issueAgeCredentialOnChain({
    secret,
    birthDate: ADULT_BIRTH_DATE,
  });
  const ttl = Number(cred.expiresAt - cred.issuedAt);
  console.log("    issuedAt (unix):", cred.issuedAt.toString());
  console.log("    expiresAt (unix):", cred.expiresAt.toString());
  console.log("    TTL (秒):", ttl);
  console.log(
    "    剩余有效 (秒):",
    Number(cred.expiresAt) - unixNowSeconds()
  );
  if (ttl !== CREDENTIAL_TTL_SECONDS) {
    throw new Error(
      `TTL 应为 ${CREDENTIAL_TTL_SECONDS}，实际 ${ttl}（issuedAt/expiresAt 须同一基准时刻计算）`
    );
  }

  const nonce =
    BigInt("0x" + "ab".repeat(32)) ^
    BigInt(Math.floor(Math.random() * 1e6));
  console.log("\n[3] 生成 proof 并链上验证 …");
  const receipt = await proveAndVerify(cv, user, cred, nonce);
  console.log("    ✓ 认证成功  tx:", receipt?.hash);
  console.log("    Gas:", receipt?.gasUsed?.toString());

  // --- 用例 B：未满 18 岁应拒绝签发 ---
  console.log("\n[4] 未满 18 岁签发应失败 …");
  try {
    await issueAgeCredentialOnChain({
      secret: randomSecret(),
      birthDate: MINOR_BIRTH_DATE,
    });
    throw new Error("未预期的签发成功");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!msg.includes("未满 18 岁")) throw e;
    console.log("    ✓ 已拒绝:", msg);
  }

  // --- 用例 C：已过期凭证应无法完成验证流程 ---
  console.log("\n[5] 过期凭证应无法认证 …");
  const expiredCred = await issueAgeCredentialOnChain({
    secret: randomSecret(),
    birthDate: ADULT_BIRTH_DATE,
    issuedAt: unixNowSeconds() - 7200,
    expiresAt: unixNowSeconds() - 3600,
  });
  try {
    await proveAndVerify(
      cv,
      user,
      expiredCred,
      nonce + 1n
    );
    throw new Error("未预期的过期凭证认证成功");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!msg.includes("凭证已过期")) throw e;
    console.log("    ✓ 已拦截:", msg);
  }

  // --- 用例 D：再次签发，TTL 恒为 3600 ---
  console.log("\n[6] 再次签发，验证 TTL 恒为 1h …");
  const fresh = await issueAgeCredentialOnChain({
    secret: randomSecret(),
    birthDate: ADULT_BIRTH_DATE,
  });
  const freshTtl = Number(fresh.expiresAt - fresh.issuedAt);
  if (freshTtl !== CREDENTIAL_TTL_SECONDS) {
    throw new Error(`二次签发 TTL 异常: ${freshTtl}`);
  }
  if (isCredentialExpired(Number(fresh.expiresAt))) {
    throw new Error("新签凭证不应已过期");
  }
  console.log("    ✓ TTL =", freshTtl, "秒，未过期");

  console.log("\n========================================");
  console.log("全部用例通过：年龄>18 凭证 + 1 小时有效期");
  console.log("========================================");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("\n✗ 测试失败:", e);
    process.exit(1);
  });
