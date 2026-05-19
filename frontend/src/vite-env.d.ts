/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_RPC_URL?: string;
  readonly VITE_AUTH_ADDRESS?: string;
  readonly VITE_CHAIN_ID?: string;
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

declare module "snarkjs" {
  export const groth16: {
    fullProve: (
      input: Record<string, string>,
      wasmFile: string,
      zkeyFile: string
    ) => Promise<{
      proof: Groth16Proof;
      publicSignals: string[];
    }>;
  };
  export interface Groth16Proof {
    pi_a: string[];
    pi_b: string[][];
    pi_c: string[];
    protocol: string;
    curve: string;
  }
}
