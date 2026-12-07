import { LAMPORTS_PER_SOL, type Connection, type PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { usdcMint } from "./client";

export async function solBalance(conn: Connection, owner: PublicKey): Promise<number> {
  return (await conn.getBalance(owner)) / LAMPORTS_PER_SOL;
}

/** Human mUSDC balance (0 if no token account). */
export async function usdcBalance(conn: Connection, owner: PublicKey): Promise<number> {
  try {
    const r = await conn.getTokenAccountBalance(getAssociatedTokenAddressSync(usdcMint(), owner));
    return Number(r.value.uiAmountString ?? 0);
  } catch {
    return 0;
  }
}
