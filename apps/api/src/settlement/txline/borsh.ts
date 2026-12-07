// Minimal IDL-driven Borsh encoder for the few txoracle types we send (structs, vec, option, ints, bool, string, [u8;N]).
// API payloads use PascalCase / camelCase keys; IDL fields are snake_case: keys are matched ignoring case and underscores.
type Idl = { types: { name: string; type: { kind: string; fields?: { name: string; type: unknown }[] } }[] };

const norm = (s: string) => s.replace(/_/g, "").toLowerCase();

function writeInt(bytes: number, v: bigint, signed: boolean): Buffer {
  const b = Buffer.alloc(bytes);
  if (bytes === 8) {
    if (signed) b.writeBigInt64LE(v);
    else b.writeBigUInt64LE(v);
  } else if (bytes === 4) {
    if (signed) b.writeInt32LE(Number(v));
    else b.writeUInt32LE(Number(v));
  }
  else if (bytes === 2) b.writeUInt16LE(Number(v));
  else b.writeUInt8(Number(v));
  return b;
}

export function encodeType(idl: Idl, type: unknown, value: unknown): Buffer {
  if (typeof type === "string") {
    switch (type) {
      case "i64": return writeInt(8, BigInt(value as number), true);
      case "u64": return writeInt(8, BigInt(value as number), false);
      case "i32": return writeInt(4, BigInt(value as number), true);
      case "u32": return writeInt(4, BigInt(value as number), false);
      case "u16": return writeInt(2, BigInt(value as number), false);
      case "u8": return writeInt(1, BigInt(value as number), false);
      case "bool": return Buffer.from([value ? 1 : 0]);
      case "string": {
        const s = Buffer.from(String(value), "utf8");
        return Buffer.concat([writeInt(4, BigInt(s.length), false), s]);
      }
      default: throw new Error(`unsupported IDL type ${type}`);
    }
  }
  const t = type as { defined?: string | { name: string }; array?: [unknown, number]; vec?: unknown; option?: unknown };
  if (t.defined) return encodeStruct(idl, typeof t.defined === "string" ? t.defined : t.defined.name, value as Record<string, unknown>);
  if (t.array) {
    const arr = Buffer.from(value as number[]);
    if (arr.length !== t.array[1]) throw new Error(`array length ${arr.length} != ${t.array[1]}`);
    return arr;
  }
  if (t.vec) {
    const items = value as unknown[];
    return Buffer.concat([writeInt(4, BigInt(items.length), false), ...items.map((x) => encodeType(idl, t.vec, x))]);
  }
  if (t.option) return value == null ? Buffer.from([0]) : Buffer.concat([Buffer.from([1]), encodeType(idl, t.option, value)]);
  throw new Error(`unsupported IDL type ${JSON.stringify(type)}`);
}

export function encodeStruct(idl: Idl, name: string, payload: Record<string, unknown>): Buffer {
  const def = idl.types.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (!def || def.type.kind !== "struct") throw new Error(`struct ${name} not in IDL`);
  return Buffer.concat(
    (def.type.fields ?? []).map((f) => {
      const key = Object.keys(payload).find((k) => norm(k) === norm(f.name));
      const optional = typeof f.type === "object" && f.type !== null && "option" in (f.type as object);
      if (key === undefined && !optional) throw new Error(`missing field ${f.name} for ${name}`);
      return encodeType(idl, f.type, key === undefined ? null : payload[key]);
    }),
  );
}
