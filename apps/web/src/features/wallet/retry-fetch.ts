/** fetch wrapper for the public devnet RPC: retries HTTP 429 with exponential backoff. */
export async function retryFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  let res = await fetch(input, init);
  for (let i = 0; i < 4 && res.status === 429; i++) {
    await new Promise((r) => setTimeout(r, 400 * 2 ** i));
    res = await fetch(input, init);
  }
  return res;
}
