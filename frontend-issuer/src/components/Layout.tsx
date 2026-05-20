import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { VERIFY_PORTAL } from "../api/client";

export function Layout() {
  const { pathname } = useLocation();
  const { token, phone, logout } = useAuth();

  return (
    <div className="layout">
      <header className="header">
        <div className="brand">
          <span className="brand-mark issuer">签发</span>
          <span>凭证签发中心</span>
          <span className="port-tag">:5173</span>
        </div>
        <nav className="nav">
          {token ? (
            <>
              <Link to="/apply" className={pathname === "/apply" ? "active" : ""}>
                申请凭证
              </Link>
              <Link
                to="/credentials"
                className={pathname === "/credentials" ? "active" : ""}
              >
                我的凭证
              </Link>
              <button type="button" className="nav-btn" onClick={logout}>
                退出
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className={pathname === "/login" ? "active" : ""}>
                登录
              </Link>
              <Link
                to="/register"
                className={pathname === "/register" ? "active" : ""}
              >
                注册
              </Link>
            </>
          )}
        </nav>
      </header>
      <main className="main">
        {token && phone && (
          <p className="session-bar">
            已登录：<code>{phone}</code>
          </p>
        )}
        <Outlet />
      </main>
      <footer className="footer">
        签发端与验证端分离运行。链上认证请前往{" "}
        <a href={VERIFY_PORTAL} target="_blank" rel="noreferrer">
          验证门户 ({VERIFY_PORTAL.replace("http://", "")})
        </a>
      </footer>
    </div>
  );
}
