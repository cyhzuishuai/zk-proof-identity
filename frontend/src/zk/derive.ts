import { keccak256, toUtf8Bytes } from "ethers";
import { toField } from "./field";

/** 从口令派生链下 secret（仅本地，不上传） */
export function deriveSecretFromPassword(password: string): bigint {
  const hash = keccak256(toUtf8Bytes(password));
  return toField(BigInt(hash));
}
