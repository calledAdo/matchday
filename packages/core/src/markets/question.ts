export const MAX_QUESTION_BYTES = 64;

const encoder = new TextEncoder();
export const byteLength = (s: string) => encoder.encode(s).length;

/** Truncate to at most `maxBytes` UTF-8 bytes on a code point boundary, adding "…" when cut. */
export function truncateUtf8(s: string, maxBytes: number): string {
  if (byteLength(s) <= maxBytes) return s;
  const ellipsis = "…"; // 3 bytes
  if (maxBytes < 3) return "";
  const budget = maxBytes - 3;
  let out = "";
  let used = 0;
  for (const ch of Array.from(s)) {
    const b = byteLength(ch);
    if (used + b > budget) break;
    out += ch;
    used += b;
  }
  return out.trimEnd() + ellipsis;
}

/** Collapse whitespace/control characters so a name cannot break the question. */
export function cleanName(name: string): string {
  return name.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Build a question from a template where `{0}`, `{1}`... are names, guaranteeing <= maxBytes UTF-8.
 * The byte budget left after the fixed text is shared between names: short names keep
 * what they need, the long ones are truncated.
 */
export function buildQuestion(template: string, names: string[], maxBytes = MAX_QUESTION_BYTES): string {
  const cleaned = names.map(cleanName);
  const fixed = byteLength(template.replace(/\{\d+\}/g, ""));
  let remaining = maxBytes - fixed;
  if (remaining < cleaned.length * 4) throw new Error(`question template too long: ${template}`);

  const budgets = cleaned.map(() => 0);
  const order = cleaned.map((_, i) => i).sort((i, j) => byteLength(cleaned[i]) - byteLength(cleaned[j]));
  order.forEach((idx, pos) => {
    const share = Math.floor(remaining / (order.length - pos));
    budgets[idx] = Math.min(byteLength(cleaned[idx]), share);
    remaining -= budgets[idx];
  });
  const fitted = cleaned.map((n, i) => truncateUtf8(n, Math.max(budgets[i], 0)) || "?");
  const q = template.replace(/\{(\d+)\}/g, (_, i: string) => fitted[Number(i)]);
  if (byteLength(q) > maxBytes) throw new Error(`question exceeds ${maxBytes} bytes: ${q}`);
  return q;
}
