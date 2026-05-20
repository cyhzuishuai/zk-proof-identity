import { Link, Outlet, useLocation } from "react-router-dom";

const ISSUER_PORTAL =
  import.meta.env.VITE_ISSUER_PORTAL_URL ?? "http://127.0.0.1:5173";

export function Layout() {
  const { pathname } = useLocation();

  return (
    <div className="layout">
      <header className="header">
        <div className="brand">
          <span className="brand-mark verify">验证</span>
          <span>链上认证门户</span>
          <span className="port-tag">:5174</span>
        </div>
        <nav className="nav">
          <Link to="/age" className={pathname === "/age" ? "active" : ""}>
            年龄凭证验证
          </Link>
        </nav>
      </header>
      <main className="main">
        <Outlet />
      </main>
      <footer className="footer">
        凭证签发请前往{" "}
        <a href={ISSUER_PORTAL} target="_blank" rel="noreferrer">
          签发中心 ({ISSUER_PORTAL.replace("http://", "")})
        </a>
        。本站点仅做 zk proof 与链上验证。
      </footer>
    </div>
  );
}
