import {
  parseCredentialBundle,
  type CredentialBundle,
} from "@shared/credential-bundle";
import { CredentialType, isCredentialExpired } from "@shared/credential-types";
import { deriveSecret } from "@shared/secret-kdf";
import { useState } from "react";
import { ethers } from "ethers";
import {
  buildAgeCircuitInput,
  generateAgeProof,
  proofToCalldata,
} from "../proof/ageProof";
import { connectWallet } from "../web3/wallet";
import { loadDeployments } from "../web3/config";

const AUTH_API = import.meta.env.VITE_AUTH_API_URL ?? "";
const ISSUER_PORTAL =
  import.meta.env.VITE_ISSUER_PORTAL_URL ?? "http://127.0.0.1:5173";

const BUNDLE_KEY = "zk-credential-bundle";

function loadBundle(): CredentialBundle | null {
  const raw = localStorage.getItem(BUNDLE_KEY);
  if (!raw) return null;
  try {
    return parseCredentialBundle(raw);
  } catch {
    return null;
  }
}

export function AgeVerifyPage() {
  const [password, setPassword] = useState("");
  const [bundle, setBundle] = useState<CredentialBundle | null>(loadBundle);
  const [status, setStatus] = useState("");
  const [detail, setDetail] = useState("");

  function importFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseCredentialBundle(String(reader.result));
        localStorage.setItem(BUNDLE_KEY, JSON.stringify(parsed));
        setBundle(parsed);
        setStatus(`已导入 ${parsed.phone} 的凭证包`);
      } catch (e) {
        setStatus(String(e));
      }
    };
    reader.readAsText(file);
  }

  async function handleVerify() {
    if (!bundle) throw new Error("请先导入凭证包（从签发端 :5173 导出）");
    const entry = bundle.entries[CredentialType.AGE_OVER_18];
    if (!entry) throw new Error("凭证包中无年龄凭证");
    if (!password) throw new Error("请输入注册密码以派生 secret");

    const secret = await deriveSecret(bundle.phone, password);
    const c = entry.credential;
    const userCommitment = String(c.userCommitment);
    const expected = bundle.userCommitment;
    if (userCommitment !== expected) {
      throw new Error("密码错误或凭证包与账户不匹配");
    }

    const expiresAtUnix = Number(c.expiresAt);
    if (isCredentialExpired(expiresAtUnix)) {
      throw new Error(`凭证已过期，请回到签发端重新申请`);
    }

    const { signer, address } = await connectWallet();
    const ch = await fetch(`${AUTH_API}/api/v1/challenge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress: address }),
    });
    const { nonce } = await ch.json();

    const birthDate =
      typeof c.credentialSubject === "object" && c.credentialSubject
        ? Number((c.credentialSubject as { birthDate: number }).birthDate)
        : Number(c.birthDate);

    const adultThresholdDate = BigInt(
      entry.adultThresholdDate ??
        Math.floor(new Date().getFullYear() - 18) * 10000
    );

    const input = await buildAgeCircuitInput({
      secret,
      birthDate: BigInt(birthDate),
      credentialId: BigInt(String(c.credentialId)),
      salt: BigInt(String(c.salt)),
      issuerId: BigInt(String(c.issuerId)),
      issuedAt: BigInt(String(c.issuedAt)),
      expiresAt: BigInt(String(c.expiresAt)),
      userCommitment: BigInt(userCommitment),
      credentialHash: BigInt(String(c.credentialHash)),
      issuerPublicKeyHash: BigInt(String(c.issuerPublicKeyHash)),
      nonce: BigInt(nonce),
      adultThresholdDate,
    });

    setStatus("生成 proof …");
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
    const deployments = await loadDeployments();
    const cvAddr = (deployments as { credentialVerifier?: string })
      .credentialVerifier;
    if (!cvAddr) throw new Error("未配置 credentialVerifier，请先 npm run deploy:local");

    const abi = [
      "function verifyCredential(uint256[2] calldata a, uint256[2][2] calldata b, uint256[2] calldata c, uint256[7] calldata publicSignals, uint256 nonce)",
    ];
    const contract = new ethers.Contract(cvAddr, abi, signer);
    setStatus("提交链上验证 …");
    const tx = await contract.verifyCredential(
      [calldata.a[0], calldata.a[1]],
      [
        [calldata.b[0][0], calldata.b[0][1]],
        [calldata.b[1][0], calldata.b[1][1]],
      ],
      [calldata.c[0], calldata.c[1]],
      pub,
      BigInt(nonce)
    );
    const receipt = await tx.wait();
    setStatus("链上认证成功");
    setDetail(`tx: ${receipt?.hash}\nGas: ${receipt?.gasUsed?.toString()}`);
  }

  const ageEntry = bundle?.entries[CredentialType.AGE_OVER_18];

  return (
    <section className="card">
      <h1>年龄凭证链上验证</h1>
      <p className="muted">
        验证门户独立运行于 <code>:5174</code>。请先在{" "}
        <a href={ISSUER_PORTAL} target="_blank" rel="noreferrer">
          签发端 (:5173)
        </a>{" "}
        完成注册、审核与导出凭证包。
      </p>

      <div className="form">
        <label>
          导入凭证包 (JSON)
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importFile(f);
            }}
          />
        </label>
        {bundle && (
          <p className="muted">
            已加载：<code>{bundle.phone}</code>
            {ageEntry
              ? ` · 年龄凭证 expires ${ageEntry.credential.expiresAt}`
              : " · 无年龄凭证"}
          </p>
        )}
        <label>
          注册密码（派生 zk secret，不上传）
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        <button type="button" onClick={() => handleVerify().catch((e) => setStatus(String(e)))}>
          连接钱包并链上验证
        </button>
      </div>
      {status && <p className="status-msg">{status}</p>}
      {detail && <pre className="status-detail">{detail}</pre>}
    </section>
  );
}
