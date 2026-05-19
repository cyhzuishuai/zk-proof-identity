import { Link, Outlet, useLocation } from "react-router-dom";

export function Layout() {
  const { pathname } = useLocation();

  return (
    <div className="layout">
      <header className="header">
        <div className="brand">
          <span className="brand-mark">zk</span>
          <span>轻量化身份认证</span>
        </div>
        <nav className="nav">
          <Link
            to="/register"
            className={pathname === "/register" ? "active" : ""}
          >
            注册
          </Link>
          <Link to="/login" className={pathname === "/login" ? "active" : ""}>
            登录
          </Link>
        </nav>
      </header>
      <main className="main">
        <Outlet />
      </main>
      <footer className="footer">
        secret / salt 仅存浏览器本地，不上传服务器或合约。
      </footer>
    </div>
  );
}
