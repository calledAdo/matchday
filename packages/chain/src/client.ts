// Browser + server safe. The Node-only keeper client lives in `./keeper`.
// NOTE: @anchor-lang/core is CJS; under tsx scripts this resolves through the CJS build.
import { Connection, PublicKey } from "@solana/web3.js";
import { PmAmmClient } from "@pm-amm/sdk";
import { PROGRAM_ID, USDC_MINT, rpcUrl } from "./config";

export const programId = () => new PublicKey(PROGRAM_ID);
export const usdcMint = () => new PublicKey(USDC_MINT);

export function connection(url = rpcUrl()): Connection {
  return new Connection(url, "confirmed");
}

/** Read-only pm-AMM client (reads, PDA helpers, `ix.*` builders). Cannot sign. */
export function readOnlyClient(conn: Connection = connection()): PmAmmClient {
  return PmAmmClient.readOnly(conn, programId(), usdcMint());
}
