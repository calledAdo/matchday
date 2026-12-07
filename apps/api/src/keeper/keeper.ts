import nacl from "tweetnacl";
import { config } from "../config";
// Node only (reads a keypair file). Never import from browser code.
import fs from "node:fs";
import path from "node:path";
import { Keypair, PublicKey, Transaction, SystemProgram, sendAndConfirmTransaction, type Connection } from "@solana/web3.js";
import { createRequire } from 'node:module';
import type { PmAmmClient } from '@pm-amm/sdk';
const sdk = createRequire(import.meta.url)('@pm-amm/sdk') as typeof import('@pm-amm/sdk');
const { AnchorProvider, Wallet } = createRequire(import.meta.url)('@anchor-lang/core') as typeof import('@anchor-lang/core');
import { connection, programId, usdcMint } from "@matchday/chain/client";

export const KEEPER_PATH = config.KEEPER_KEYPAIR_PATH ?? path.join(/* turbopackIgnore: true */ import.meta.dirname, "../../../..", ".secrets", "keeper.json");

export function keeperExists(file = KEEPER_PATH): boolean {
  return !!config.KEEPER_SECRET_JSON || fs.existsSync(/* turbopackIgnore: true */ file);
}

function loadKeeper(file = KEEPER_PATH): Keypair {
  // Deployments without a filesystem secret can pass the same JSON array via env.
  if (config.KEEPER_SECRET_JSON) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(config.KEEPER_SECRET_JSON) as number[]));
  if (!fs.existsSync(/* turbopackIgnore: true */ file)) throw new Error(`keeper keypair not found at ${file}. Run: pnpm tsx scripts/keeper-wallet.ts`);
  return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ file, "utf8")) as number[]));
}

/** Creates `.secrets/keeper.json` (mode 0600) if missing. Never logs the secret key. */
function ensureKeeper(file = KEEPER_PATH): { keypair: Keypair; created: boolean } {
  if (keeperExists(file)) return { keypair: loadKeeper(file), created: false };
  const kp = Keypair.generate();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  return { keypair: kp, created: true };
}

/** Signing client for the keeper (market authority + resolver). */
export function keeperClient(conn: Connection = connection()): { client: PmAmmClient; publicKey: Keypair["publicKey"]; conn: Connection } {
  const keypair = loadKeeper();
  const provider = new AnchorProvider(conn, new Wallet(keypair), { commitment: "confirmed" });
  return { client: sdk.PmAmmClient.fromProvider(provider, programId(), usdcMint()), publicKey: keypair.publicKey, conn };
}

export function keeperAddress() { return loadKeeper().publicKey; }
export function ensureKeeperAddress() {
  const {keypair, created} = ensureKeeper();
  return {publicKey: keypair.publicKey, created};
}
export function signTransaction(tx: Transaction) { tx.sign(loadKeeper()); }
export function partiallySignTransaction(tx: Transaction) { tx.partialSign(loadKeeper()); }
export function signMessage(message: Uint8Array) { return nacl.sign.detached(message, loadKeeper().secretKey); }

export function fundTestWallet(conn: Connection, recipient: PublicKey) {
  const keeper = loadKeeper();
  const transaction = new Transaction().add(SystemProgram.transfer({fromPubkey: keeper.publicKey, toPubkey: recipient, lamports: 80000000}));
  return sendAndConfirmTransaction(conn, transaction, [keeper], {commitment: 'confirmed'});
}
