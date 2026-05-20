/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AUTH_API_URL: string;
  readonly VITE_VERIFY_PORTAL_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "circomlibjs" {
  export function buildPoseidon(): Promise<{
    (inputs: bigint[]): unknown;
    F: { toString(v: unknown): string };
  }>;
}
