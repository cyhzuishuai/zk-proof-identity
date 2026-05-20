/** 开发环境走 Vite 同源代理 /api → :8080；生产可设 VITE_AUTH_API_URL */
const AUTH_API = import.meta.env.VITE_AUTH_API_URL ?? "";
const VERIFY_PORTAL =
  import.meta.env.VITE_VERIFY_PORTAL_URL ?? "http://127.0.0.1:5174";

export { AUTH_API, VERIFY_PORTAL };

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  const res = await fetch(`${AUTH_API}${path}`, {
    ...options,
    headers,
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `HTTP ${res.status}`);
  }
  return data;
}
