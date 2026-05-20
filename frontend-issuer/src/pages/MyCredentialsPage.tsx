import { CREDENTIAL_TYPE_LABEL, CredentialType } from "@shared/credential-types";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { downloadCredentialBundle } from "@shared/credential-bundle";
import { apiFetch, VERIFY_PORTAL } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { loadLocalBundle } from "../storage/bundle";

interface CredIndex {
  credentialType: number;
  typeLabel: string;
  issuedAt: number;
  expiresAt: number;
  status: string;
}

export function MyCredentialsPage() {
  const { token } = useAuth();
  const [items, setItems] = useState<CredIndex[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    apiFetch<{ items: CredIndex[] }>("/api/v1/credentials/me", { token })
      .then((data) => setItems(data.items))
      .catch((e) => setError(String(e)));
  }, [token]);

  const local = loadLocalBundle();

  return (
    <section className="card">
      <h1>我的凭证</h1>
      <p className="muted">服务端仅存索引；完整凭证在本地或导出的 JSON 文件中。</p>
      {error && <p className="error-text">{error}</p>}
      {items.length === 0 ? (
        <p className="muted">暂无已签发凭证。</p>
      ) : (
        <ul className="cred-list">
          {items.map((c) => (
            <li key={`${c.credentialType}-${c.issuedAt}`}>
              <strong>{c.typeLabel}</strong>
              <span>
                {new Date(c.issuedAt * 1000).toLocaleString()} —{" "}
                {new Date(c.expiresAt * 1000).toLocaleString()}
              </span>
              <span className="badge">{c.status}</span>
            </li>
          ))}
        </ul>
      )}
      {local && Object.keys(local.entries).length > 0 && (
        <div className="form" style={{ marginTop: "1rem" }}>
          <button type="button" onClick={() => downloadCredentialBundle(local)}>
            导出本地凭证包
          </button>
          <a className="btn-secondary-link" href={VERIFY_PORTAL} target="_blank" rel="noreferrer">
            前往验证门户
          </a>
        </div>
      )}
      <Link to="/apply" className="btn-link">
        申请新凭证
      </Link>
    </section>
  );
}

export function credentialTypeName(t: number): string {
  return CREDENTIAL_TYPE_LABEL[t as CredentialType] ?? String(t);
}
