/** 凭证类型编码（与电路、合约、数据库一致） */
export enum CredentialType {
  AGE_OVER_18 = 1,
  STUDENT_IDENTITY = 2,
  DRIVING_LICENSE = 3,
}

export const CREDENTIAL_TYPE_LABEL: Record<CredentialType, string> = {
  [CredentialType.AGE_OVER_18]: "AGE_OVER_18",
  [CredentialType.STUDENT_IDENTITY]: "STUDENT_IDENTITY",
  [CredentialType.DRIVING_LICENSE]: "DRIVING_LICENSE",
};

/** 默认 Issuer 域内 ID（与电路、合约注册一致） */
export const DEFAULT_ISSUER_ID = 1n;
export const DEFAULT_APP_ID = 1001n;
export const DEFAULT_ACTION_ID = 1n;

/** 日期格式 YYYYMMDD（仅 birthDate / adultThreshold） */
export function formatDateYYYYMMDD(d: Date): number {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return y * 10000 + m * 100 + day;
}

/** Unix 秒（凭证 issuedAt / expiresAt） */
export function unixNowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** 凭证默认有效期：1 小时 */
export const CREDENTIAL_TTL_SECONDS = 3600;

/** 在同一时刻计算 issuedAt / expiresAt，避免两次取时间导致 TTL 偏差 */
export function buildCredentialTimestamps(
  ttlSeconds = CREDENTIAL_TTL_SECONDS,
  nowUnix = unixNowSeconds()
): { issuedAt: number; expiresAt: number; ttlSeconds: number } {
  return {
    issuedAt: nowUnix,
    expiresAt: nowUnix + ttlSeconds,
    ttlSeconds,
  };
}

export function unixExpiresInSeconds(
  ttlSeconds = CREDENTIAL_TTL_SECONDS,
  fromUnix?: number
): number {
  const base = fromUnix ?? unixNowSeconds();
  return base + ttlSeconds;
}

export function isCredentialExpired(
  expiresAtUnix: number,
  nowUnix = unixNowSeconds()
): boolean {
  return nowUnix > expiresAtUnix;
}

/** 剩余有效秒数；已过期返回 0 */
export function credentialRemainingSeconds(
  expiresAtUnix: number,
  nowUnix = unixNowSeconds()
): number {
  return Math.max(0, expiresAtUnix - nowUnix);
}

/** 年满 18 岁阈值：reference 日期减 18 年 */
export function adultThresholdDate(reference = new Date()): number {
  const d = new Date(reference);
  d.setFullYear(d.getFullYear() - 18);
  return formatDateYYYYMMDD(d);
}
