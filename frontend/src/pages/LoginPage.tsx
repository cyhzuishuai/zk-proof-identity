import { useState } from "react";
import { loadCredentials, clearCredentials, hasCredentials } from "../zk/credentials";
import { deriveSecretFromPassword } from "../zk/derive";
import { buildCircuitInput, generateGroth16Proof } from "../zk/proof";
import { connectWallet, hasWallet } from "../web3/wallet";
import { loadDeployments } from "../web3/config";
import {
  authenticateWithProof,
  fetchOnChainCommitment,
  requestNonce,
} from "../web3/authContract";
import { StatusBox } from "../components/StatusBox";

export function LoginPage() {
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">(
    "idle"
  );
  const [message, setMessage] = useState("");
  const [detail, setDetail] = useState("");
  const [stored] = useState(hasCredentials());

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setDetail("");

    const creds = loadCredentials();
    if (!creds) {
      setStatus("error");
      setMessage("请先在注册页完成注册");
      return;
    }
    if (!hasWallet()) {
      setStatus("error");
      setMessage("请安装 MetaMask");
      return;
    }

    setStatus("loading");
    setMessage("获取 nonce → 链下生成证明 → 链上验证…");

    try {
      const secret = deriveSecretFromPassword(password);
      if (secret.toString() !== creds.secret) {
        throw new Error("口令错误，无法派生匹配的 secret");
      }

      const { signer, address } = await connectWallet();
      const deployments = await loadDeployments();
      const authAddr = deployments.identityAuth;
      if (!authAddr) {
        throw new Error("未配置合约地址，请先部署并 sync");
      }

      const onChain = await fetchOnChainCommitment(authAddr, signer, address);
      if (onChain === 0n) {
        throw new Error("当前地址未在链上注册");
      }
      if (onChain.toString() !== creds.commitment) {
        throw new Error("链上 commitment 与本地不一致，请用注册时的钱包");
      }

      const nonce = await requestNonce(authAddr, signer);
      const input = await buildCircuitInput(
        BigInt(creds.secret),
        BigInt(creds.salt),
        nonce
      );
      const { proof, publicSignals, ms } = await generateGroth16Proof(input);
      const receipt = await authenticateWithProof(
        authAddr,
        signer,
        proof,
        publicSignals,
        nonce
      );

      setStatus("success");
      setMessage("认证成功");
      setDetail(
        `地址: ${address}\nnonce: ${nonce.toString()}\n证明耗时: ${ms} ms\nGas: ${receipt?.gasUsed?.toString() ?? "-"}`
      );
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "认证失败");
    }
  }

  function handleClear() {
    clearCredentials();
    setStatus("idle");
    setMessage("已清除本地凭证");
    setDetail("");
  }

  return (
    <section className="card">
      <h1>登录（zk 认证）</h1>
      <p className="muted">
        合约发放 nonce → 浏览器内 Groth16 证明 →{" "}
        <code>authenticate</code> 链上验证。
      </p>

      {!stored && (
        <p className="warn">尚未在本机注册，请先前往注册页。</p>
      )}

      <form onSubmit={handleLogin} className="form">
        <label>
          口令
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="注册时使用的口令"
            autoComplete="current-password"
          />
        </label>
        <button type="submit" disabled={status === "loading" || !stored}>
          {status === "loading" ? "生成证明并提交…" : "连接钱包并认证"}
        </button>
      </form>

      <button type="button" className="btn-secondary" onClick={handleClear}>
        清除本地凭证
      </button>

      <StatusBox status={status} message={message} detail={detail} />
    </section>
  );
}
