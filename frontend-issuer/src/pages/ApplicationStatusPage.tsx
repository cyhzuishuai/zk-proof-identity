import {
  buildCredentialBundle,
  downloadCredentialBundle,
  type CredentialBundleEntry,
} from "@shared/credential-bundle";
import { CredentialType } from "@shared/credential-types";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiFetch, VERIFY_PORTAL } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Spinner } from "../components/Spinner";
import { loadLocalBundle, mergeBundleEntry, saveLocalBundle } from "../storage/bundle";

interface ApplicationDetail {
  applicationId: number;
  credentialType: CredentialType;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectReason?: string;
  credential?: Record<string, unknown>;
  adultThresholdDate?: number;
  ttlSeconds?: number;
  verifyPortalUrl?: string;
}

export function ApplicationStatusPage() {
  const { id } = useParams();
  const { token, phone, userCommitment } = useAuth();
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token || !id) return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval>;

    async function poll() {
      try {
        const data = await apiFetch<ApplicationDetail>(
          `/api/v1/applications/${id}`,
          { token: token! }
        );
        if (cancelled) return;
        setDetail(data);

        if (data.status === "APPROVED" && data.credential && phone && userCommitment) {
          const entry: CredentialBundleEntry = {
            credentialType: data.credentialType,
            credential: data.credential,
            adultThresholdDate: data.adultThresholdDate,
            ttlSeconds: data.ttlSeconds,
          };
          const merged = mergeBundleEntry(
            loadLocalBundle() ??
              buildCredentialBundle({ phone, userCommitment, entries: {} }),
            data.credentialType,
            entry
          );
          saveLocalBundle(merged);
        }

        if (data.status !== "PENDING") {
          clearInterval(timer);
        }
      } catch (err) {
        if (!cancelled) setError(String(err));
      }
    }

    poll();
    timer = setInterval(poll, 1500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [token, id, phone, userCommitment]);

  if (error) {
    return (
      <section className="card">
        <p className="error-text">{error}</p>
        <Link to="/apply">返回申请</Link>
      </section>
    );
  }

  if (!detail) {
    return (
      <section className="card center">
        <Spinner label="加载申请状态…" />
      </section>
    );
  }

  if (detail.status === "PENDING") {
    return (
      <section className="card center review-card">
        <Spinner label="管理员正在审核您的材料，请稍候…" />
        <p className="muted">申请编号 #{detail.applicationId}</p>
      </section>
    );
  }

  if (detail.status === "REJECTED") {
    return (
      <section className="card">
        <h1>审核未通过</h1>
        <p className="error-text">{detail.rejectReason ?? "材料不符合要求"}</p>
        <Link to="/apply" className="btn-link">
          重新申请
        </Link>
      </section>
    );
  }

  const verifyUrl = detail.verifyPortalUrl ?? VERIFY_PORTAL;

  function exportBundle() {
    const bundle = loadLocalBundle();
    if (!bundle) return;
    downloadCredentialBundle(bundle);
  }

  return (
    <section className="card">
      <h1>审核通过，凭证已签发</h1>
      <p className="status-success-inline">
        有效期 {detail.ttlSeconds ?? "—"} 秒（年龄凭证默认 1 小时）
      </p>
      <p className="muted">
        凭证已保存在本浏览器。验证端在不同端口，请导出凭证包后在验证门户导入。
      </p>
      <div className="form">
        <button type="button" onClick={exportBundle}>
          下载凭证包 (JSON)
        </button>
        <a
          className="btn-secondary-link"
          href={verifyUrl}
          target="_blank"
          rel="noreferrer"
        >
          打开验证门户 (:5174)
        </a>
        <Link to="/credentials" className="btn-link">
          查看我的凭证
        </Link>
      </div>
      {detail.credential && (
        <pre className="status-detail">
          {JSON.stringify(detail.credential, null, 2)}
        </pre>
      )}
    </section>
  );
}
