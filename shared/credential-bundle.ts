import { CredentialType } from "./credential-types";

/** 跨端口传递：签发端导出 → 验证端导入（不含 password / secret） */
export interface CredentialBundleEntry {
  credentialType: CredentialType;
  credential: Record<string, unknown>;
  adultThresholdDate?: number;
  ttlSeconds?: number;
}

export interface CredentialBundle {
  version: 1;
  phone: string;
  userCommitment: string;
  exportedAt: string;
  entries: Partial<Record<CredentialType, CredentialBundleEntry>>;
}

export const CREDENTIAL_BUNDLE_FILENAME = "zk-credential-bundle.json";

export function buildCredentialBundle(params: {
  phone: string;
  userCommitment: string;
  entries: Partial<Record<CredentialType, CredentialBundleEntry>>;
}): CredentialBundle {
  return {
    version: 1,
    phone: params.phone,
    userCommitment: params.userCommitment,
    exportedAt: new Date().toISOString(),
    entries: params.entries,
  };
}

export function downloadCredentialBundle(bundle: CredentialBundle): void {
  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = CREDENTIAL_BUNDLE_FILENAME;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseCredentialBundle(raw: string): CredentialBundle {
  const data = JSON.parse(raw) as CredentialBundle;
  if (data.version !== 1 || !data.phone || !data.userCommitment) {
    throw new Error("无效的凭证包格式");
  }
  return data;
}
