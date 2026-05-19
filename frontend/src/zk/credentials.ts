const STORAGE_KEY = "zk-identity-credentials-v1";

export interface StoredCredentials {
  secret: string;
  salt: string;
  commitment: string;
  createdAt: string;
}

export function saveCredentials(creds: StoredCredentials): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(creds));
}

export function loadCredentials(): StoredCredentials | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredCredentials;
  } catch {
    return null;
  }
}

export function clearCredentials(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export function hasCredentials(): boolean {
  return loadCredentials() !== null;
}
