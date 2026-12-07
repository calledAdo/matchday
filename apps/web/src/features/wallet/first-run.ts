const memory = new Map<string, string>();

export function walletFlag(address: string, flag: string) {
  const key = `matchday:${address}:${flag}`;
  try { return memory.get(key) ?? localStorage.getItem(key); }
  catch { return memory.get(key); }
}

export function markWallet(address: string, flag: string) {
  const key = `matchday:${address}:${flag}`;
  memory.set(key, '1');
  try { localStorage.setItem(key, '1'); } catch {}
  window.dispatchEvent(new Event('matchday-first-run'));
}
