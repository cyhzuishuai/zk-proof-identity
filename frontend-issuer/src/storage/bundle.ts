import type { CredentialBundle, CredentialBundleEntry } from "@shared/credential-bundle";
import { CredentialType } from "@shared/credential-types";

const STORAGE_KEY = "zk-credential-bundle";

export function loadLocalBundle(): CredentialBundle | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CredentialBundle;
  } catch {
    return null;
  }
}

export function saveLocalBundle(bundle: CredentialBundle): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
}

export function mergeBundleEntry(
  bundle: CredentialBundle,
  type: CredentialType,
  entry: CredentialBundleEntry
): CredentialBundle {
  const next = {
    ...bundle,
    entries: { ...bundle.entries, [type]: entry },
  };
  saveLocalBundle(next);
  return next;
}
