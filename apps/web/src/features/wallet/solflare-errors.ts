/** Shown on the ticket when a Solflare signature is cancelled or fails (not for slippage, closed markets or funds). */
export const SOLFLARE_HINT =
  "Seeing a warning in Solflare? It may be previewing on mainnet. This trade only runs on devnet, so approving is safe. To hide the warning: ⚙ → Network → Devnet.";

const REJECTED = /user (rejected|denied|declined|cancel)|rejected by (the )?user|(request|signature|transaction) (was )?(rejected|declined|cancel)/i;

/** True when the error came from Solflare's signing step (adapter error or a user rejection), not from the chain. */
export function isSolflareSignFailure(e: unknown, depth = 0): boolean {
  if (!e || typeof e !== "object" || depth > 3) return false;
  const err = e as { name?: unknown; message?: unknown; error?: unknown };
  if (err.name === "WalletSignTransactionError") return true;
  if (typeof err.message === "string" && REJECTED.test(err.message)) return true;
  return isSolflareSignFailure(err.error, depth + 1);
}
