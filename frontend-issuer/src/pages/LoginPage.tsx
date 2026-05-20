import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await login(phone.trim(), password);
      navigate("/apply");
    } catch (err) {
      setError(String(err));
    }
  }

  return (
    <section className="card">
      <h1>登录</h1>
      <p className="muted">使用注册时的手机号与密码登录。</p>
      <form className="form" onSubmit={onSubmit}>
        <label>
          手机号
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            required
          />
        </label>
        <label>
          密码
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && <p className="error-text">{error}</p>}
        <button type="submit">登录</button>
      </form>
      <p className="muted" style={{ marginTop: "1rem" }}>
        没有账号？<Link to="/register">注册</Link>
      </p>
    </section>
  );
}
