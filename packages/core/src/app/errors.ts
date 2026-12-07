/** Map SDK / RPC errors to plain English. */
export function friendlyError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  const m = raw.toLowerCase();
  if (m.includes("6007") || m.includes("slippage")) return "Price moved, try again.";
  if (m.includes("expired") || m.includes("marketended") || m.includes("not active") || m.includes("trading closed")) return "Trading closed.";
  if (m.includes("invalidduration")) return "That market can't be created right now.";
  if (m.includes("insufficient") || m.includes("debit an account") || m.includes("0x1")) return "Not enough funds in your wallet.";
  if (m.includes("429") || m.includes("too many requests")) return "The network is busy. Wait a few seconds and try again.";
  if (m.includes("blockhash") || m.includes("timeout") || m.includes("timed out")) return "The network is slow. Check your positions before retrying.";
  if (m.includes("rejected")) return "Transaction cancelled.";
  return "Something went wrong. Please try again.";
}
