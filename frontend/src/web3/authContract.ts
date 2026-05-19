import { Contract, type Signer } from "ethers";
import IdentityAuthAbi from "../abi/IdentityAuth.json";
import type { Groth16Proof } from "snarkjs";
import { proofToCalldata } from "../zk/proof";

export function getAuthContract(address: string, signer: Signer) {
  return new Contract(address, IdentityAuthAbi, signer);
}

export async function registerCommitment(
  authAddress: string,
  signer: Signer,
  commitment: string
) {
  const auth = getAuthContract(authAddress, signer);
  const tx = await auth.register(commitment);
  return tx.wait();
}

export async function requestNonce(authAddress: string, signer: Signer) {
  const auth = getAuthContract(authAddress, signer);
  const tx = await auth.requestNonce();
  await tx.wait();
  const address = await signer.getAddress();
  const nonce: bigint = await auth.pendingNonce(address);
  return nonce;
}

export async function authenticateWithProof(
  authAddress: string,
  signer: Signer,
  proof: Groth16Proof,
  publicSignals: string[],
  nonce: bigint
) {
  const calldata = proofToCalldata(proof);
  const pub: [bigint, bigint] = [
    BigInt(publicSignals[0]),
    BigInt(publicSignals[1]),
  ];
  const auth = getAuthContract(authAddress, signer);
  const tx = await auth.authenticate(
    [calldata.a[0], calldata.a[1]],
    [
      [calldata.b[0][0], calldata.b[0][1]],
      [calldata.b[1][0], calldata.b[1][1]],
    ],
    [calldata.c[0], calldata.c[1]],
    pub,
    nonce
  );
  return tx.wait();
}

export async function fetchOnChainCommitment(
  authAddress: string,
  signer: Signer,
  userAddress: string
): Promise<bigint> {
  const auth = getAuthContract(authAddress, signer);
  return auth.commitments(userAddress) as Promise<bigint>;
}
