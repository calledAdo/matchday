

export function fplErrorResponse(err: unknown) {
  const message = err instanceof Error ? err.message : "FPL request failed";
  return Response.json({ error: message }, { status: 502 });
}

/** Parse a positive integer route param, or null. */
export function parseId(raw: string): number | null {
  return /^\d{1,10}$/.test(raw) && Number(raw) > 0 ? Number(raw) : null;
}
