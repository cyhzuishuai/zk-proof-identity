import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("两次密码不一致");
      return;
    }
    try {
      await register(phone.trim(), password);
      navigate("/apply");
    } catch (err) {
      setError(String(err));
    }
  }

  return (
    <section className="card">
      <h1>注册</h1>
      <p className="muted">
        手机号作为唯一 ID；密码将派生 zk secret（不上传明文密码）。
      </p>
      <form className="form" onSubmit={onSubmit}>
        <label>
          手机号
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="13800138000"
            required
          />
        </label>
        <label>
          密码
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
        </label>
        <label>
          确认密码
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
        </label>
        {error && <p className="error-text">{error}</p>}
        <button type="submit">注册并进入</button>
      </form>
      <p className="muted" style={{ marginTop: "1rem" }}>
        已有账号？<Link to="/login">登录</Link>
      </p>
    </section>
  );
}
