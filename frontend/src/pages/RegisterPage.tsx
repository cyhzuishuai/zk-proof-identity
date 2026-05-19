import { useState } from "react";
import { deriveSecretFromPassword } from "../zk/derive";
import { randomFieldElement } from "../zk/field";
import { computeCommitment } from "../zk/poseidon";
import { saveCredentials } from "../zk/credentials";
import { connectWallet, hasWallet } from "../web3/wallet";
import { loadDeployments } from "../web3/config";
import { registerCommitment } from "../web3/authContract";
import { StatusBox } from "../components/StatusBox";

export function RegisterPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">(
    "idle"
  );
  const [message, setMessage] = useState("");
  const [detail, setDetail] = useState("");

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setDetail("");

    if (!password || password.length < 6) {
      setStatus("error");
      setMessage("口令至少 6 位");
      return;
    }
    if (password !== confirm) {
      setStatus("error");
      setMessage("两次口令不一致");
      return;
    }
    if (!hasWallet()) {
      setStatus("error");
      setMessage("请安装 MetaMask 并连接 Hardhat 本地链");
      return;
    }

    setStatus("loading");
    setMessage("正在本地计算 commitment 并提交链上注册…");

    try {
      const secret = deriveSecretFromPassword(password);
      const salt = randomFieldElement();
      const commitment = await computeCommitment(secret, salt);

      const { signer, address } = await connectWallet();
      const deployments = await loadDeployments();
      const authAddr = deployments.identityAuth;
      if (!authAddr) {
        throw new Error(
          "未配置合约地址。请先运行 hardhat node 与 npm run deploy:local，再 npm run frontend:sync"
        );
      }

      const receipt = await registerCommitment(authAddr, signer, commitment);

      saveCredentials({
        secret: secret.toString(),
        salt: salt.toString(),
        commitment,
        createdAt: new Date().toISOString(),
      });

      setStatus("success");
      setMessage("注册成功");
      setDetail(
        `地址: ${address}\ncommitment: ${commitment}\nGas: ${receipt?.gasUsed?.toString() ?? "-"}`
      );
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "注册失败");
    }
  }

  return (
    <section className="card">
      <h1>注册</h1>
      <p className="muted">
        口令仅在本地派生 <code>secret</code>，随机 <code>salt</code> 与{" "}
        <code>commitment</code> 一并保存在浏览器；链上只提交 commitment。
      </p>

      <form onSubmit={handleRegister} className="form">
        <label>
          口令
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="至少 6 位"
            autoComplete="new-password"
          />
        </label>
        <label>
          确认口令
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
          />
        </label>
        <button type="submit" disabled={status === "loading"}>
          {status === "loading" ? "处理中…" : "连接钱包并注册"}
        </button>
      </form>

      <StatusBox status={status} message={message} detail={detail} />
    </section>
  );
}
