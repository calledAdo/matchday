/**
 * Solflare as an optional second wallet. Solflare ONLY SIGNS: the AnchorProvider uses our devnet
 * connection, so every transaction is sent through our RPC (never signAndSendTransaction /
 * sendTransaction), whatever network Solflare itself is set to.
 */
import type { Connection, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient } from "@pm-amm/sdk";
import { WalletAdapterNetwork } from "@solana/wallet-adapter-base";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import { DEVNET } from "./burner";

/** Ask Solflare for devnet (a dapp cannot read which network it is actually on). */
import { network } from '@matchday/chain/network';
export const createSolflareAdapter = () => new SolflareWalletAdapter({ network: network.solflareNetwork as WalletAdapterNetwork });

/** The signing surface we need from the adapter. */
export interface Signer {
  signMessage(message:Uint8Array): Promise<Uint8Array>;
  signTransaction<T extends Transaction | VersionedTransaction>(tx: T): Promise<T>;
  signAllTransactions<T extends Transaction | VersionedTransaction>(txs: T[]): Promise<T[]>;
}

/** Anchor wallet shim: only the three members Solflare provides. */
export function signerWallet(publicKey: PublicKey, signer: Signer) {
  return {
    publicKey,
    signMessage: (message:Uint8Array) => signer.signMessage(message),
    signTransaction: <T extends Transaction | VersionedTransaction>(tx: T) => signer.signTransaction(tx),
    signAllTransactions: <T extends Transaction | VersionedTransaction>(txs: T[]) => signer.signAllTransactions(txs),
  };
}

/** A pm-AMM client that signs with Solflare and sends through `connection`. */
export function createSolflareClient(connection: Connection, publicKey: PublicKey, signer: Signer): PmAmmClient {
  const provider = new AnchorProvider(connection, signerWallet(publicKey, signer), { commitment: "confirmed" });
  const client = PmAmmClient.fromProvider(provider, DEVNET.programId, DEVNET.usdcMint);
  messageSigners.set(client,message=>signer.signMessage(message));
  transactionSigners.set(client,tx=>signer.signTransaction(tx));
  return client;
}

export const messageSigners = new WeakMap<PmAmmClient,(message:Uint8Array)=>Promise<Uint8Array>>();
export const transactionSigners = new WeakMap<PmAmmClient,(transaction:Transaction)=>Promise<Transaction>>();
