import type { Connection } from "@solana/web3.js";

/** Cluster time (unix s) from the latest block, not the local clock. */
export async function chainNow(conn: Connection): Promise<number> {
  const t = await conn.getBlockTime(await conn.getSlot("confirmed"));
  if (t == null) throw new Error("could not read cluster time");
  return t;
}
