/**
 * Just enough protobuf to read and write the few Anki messages Franki touches: deck settings,
 * note types, templates, a package's metadata and its media list. No schema, no codegen: callers
 * name the field numbers they read, taken from Anki's `proto/anki/*.proto` (each caller says
 * which message). Everything else in a message is skipped on read.
 */

import { strFromU8, strToU8 } from 'fflate';

export type Field =
  | { wire: 0; value: bigint }
  | { wire: 1 | 5; value: Uint8Array }
  | { wire: 2; value: Uint8Array };

export type Message = Map<number, Field[]>;

/**
 * The SQL placeholder for a protobuf blob in a NOT NULL column (`decks.common`). A message with
 * every field at its default is zero bytes (Anki writes X'' for a deck never studied, collapsed or
 * expanded), and an empty byte array binds as NULL: expo-sqlite passes SQLite an empty buffer's nil
 * address, which `sqlite3_bind_blob` reads as NULL, and Node's SQLite does the same for one read
 * back from a row. So write it through this, never a bare `?`.
 */
export const BLOB_PARAM = "coalesce(?, x'')";

export function decodeMessage(bytes: Uint8Array): Message {
  const out: Message = new Map();
  let i = 0;
  const varint = (): bigint => {
    let result = 0n;
    let shift = 0n;
    for (;;) {
      if (i >= bytes.length) throw new Error('truncated varint');
      const b = bytes[i++];
      result |= BigInt(b & 0x7f) << shift;
      if ((b & 0x80) === 0) return result;
      shift += 7n;
    }
  };
  while (i < bytes.length) {
    const key = Number(varint());
    const num = key >>> 3;
    const wire = key & 7;
    let field: Field;
    if (wire === 0) field = { wire: 0, value: varint() };
    else if (wire === 1) { field = { wire: 1, value: bytes.subarray(i, i + 8) }; i += 8; }
    else if (wire === 2) { const len = Number(varint()); field = { wire: 2, value: bytes.subarray(i, i + len) }; i += len; }
    else if (wire === 5) { field = { wire: 5, value: bytes.subarray(i, i + 4) }; i += 4; }
    else throw new Error(`unsupported protobuf wire type ${wire}`);
    if (!out.has(num)) out.set(num, []);
    out.get(num)!.push(field);
  }
  return out;
}

const f32 = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, 4).getFloat32(0, true);

export function uint(msg: Message, num: number): number | undefined {
  const v = msg.get(num)?.at(-1);
  return v && v.wire === 0 ? Number(v.value) : undefined;
}

export function float(msg: Message, num: number): number | undefined {
  const v = msg.get(num)?.at(-1);
  return v && v.wire === 5 ? f32(v.value) : undefined;
}

/** A repeated float, packed (one length-delimited run) or not (one fixed32 per value). */
export function floats(msg: Message, num: number): number[] {
  const out: number[] = [];
  for (const v of msg.get(num) ?? []) {
    if (v.wire === 5) out.push(f32(v.value));
    else if (v.wire === 2) for (let j = 0; j + 4 <= v.value.length; j += 4) out.push(f32(v.value.subarray(j, j + 4)));
  }
  return out;
}

export function bytesField(msg: Message, num: number): Uint8Array | undefined {
  const v = msg.get(num)?.at(-1);
  return v && v.wire === 2 ? v.value : undefined;
}

export function string(msg: Message, num: number): string | undefined {
  const b = bytesField(msg, num);
  return b ? utf8Decode(b) : undefined;
}

export function message(msg: Message, num: number): Message | undefined {
  const b = bytesField(msg, num);
  return b ? decodeMessage(b) : undefined;
}

/** Every occurrence of a repeated message field. */
export function messages(msg: Message, num: number): Message[] {
  return (msg.get(num) ?? []).filter((f) => f.wire === 2).map((f) => decodeMessage(f.value as Uint8Array));
}

// ---- writing ----

function varintBytes(n: number | bigint): number[] {
  // A negative int32/int64 is its 64-bit two's complement: ten bytes, as protobuf writes it. A
  // bigint is a 64-bit id too large for a number (sync/json.ts).
  if (typeof n === 'bigint' || n < 0) {
    const out: number[] = [];
    let v = BigInt.asUintN(64, BigInt(n));
    while (v > 127n) { out.push(Number(v & 127n) | 128); v >>= 7n; }
    out.push(Number(v));
    return out;
  }
  const out: number[] = [];
  let v = n;
  while (v > 127) { out.push((v % 128) | 128); v = Math.floor(v / 128); }
  out.push(v);
  return out;
}

function f32Bytes(v: number): number[] {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setFloat32(0, v, true);
  return Array.from(b);
}

/** A signed varint field (int32/int64) read back as a number, negative values included. */
export function int(msg: Message, num: number): number | undefined {
  const v = msg.get(num)?.at(-1);
  return v && v.wire === 0 ? Number(BigInt.asIntN(64, v.value)) : undefined;
}

/** Builds a message field by field, in the order written. */
export class MessageWriter {
  private parts: number[] = [];
  /** A varint field: uint32/uint64, bool (0/1), an enum, or int32/int64 (negatives included). */
  uint(num: number, value: number | bigint): this {
    this.parts.push(...varintBytes(num * 8), ...varintBytes(value));
    return this;
  }
  float(num: number, value: number): this {
    this.parts.push(...varintBytes(num * 8 + 5), ...f32Bytes(value));
    return this;
  }
  /** A repeated uint32, packed as proto3 writes it. */
  packedUints(num: number, values: number[]): this {
    return this.bytes(num, Uint8Array.from(values.flatMap(varintBytes)));
  }
  /** A repeated float, packed as proto3 writes it. */
  packedFloats(num: number, values: number[]): this {
    return this.bytes(num, Uint8Array.from(values.flatMap(f32Bytes)));
  }
  bytes(num: number, value: Uint8Array): this {
    this.parts.push(...varintBytes(num * 8 + 2), ...varintBytes(value.length));
    for (let i = 0; i < value.length; i++) this.parts.push(value[i]);
    return this;
  }
  string(num: number, value: string): this {
    return this.bytes(num, utf8Encode(value));
  }
  /** A fixed-width field (wire type 1 or 5) copied as read. */
  fixed(num: number, wire: 1 | 5, value: Uint8Array): this {
    this.parts.push(...varintBytes(num * 8 + wire));
    for (let i = 0; i < value.length; i++) this.parts.push(value[i]);
    return this;
  }
  finish(): Uint8Array {
    return Uint8Array.from(this.parts);
  }
}

/**
 * A message with one field replaced (or, with `value` null, removed) and every other field kept
 * exactly as it was, so a setting Franki doesn't know about survives. Fields come back grouped by
 * number, which protobuf doesn't mind.
 */
export function withField(bytes: Uint8Array, num: number, value: Uint8Array | null): Uint8Array {
  const w = new MessageWriter();
  for (const [n, fields] of decodeMessage(bytes)) {
    if (n === num) continue;
    for (const f of fields) {
      if (f.wire === 0) w.uint(n, f.value);
      else if (f.wire === 2) w.bytes(n, f.value);
      else w.fixed(n, f.wire, f.value);
    }
  }
  if (value) w.bytes(num, value);
  return w.finish();
}

/**
 * A message with one varint field set (removed when `value` is 0, as proto3 leaves a default
 * out) and every other field kept as it was, written in field-number order as prost writes a
 * message.
 */
export function withUint(bytes: Uint8Array, num: number, value: number): Uint8Array {
  return withFields(bytes, { [num]: value ? [{ wire: 0, value: BigInt(value) }] : [] });
}

/**
 * A message with the given fields replaced (an empty list removes one, as proto3 leaves a default
 * out) and every other field kept as it was, written in field-number order as prost writes a
 * message.
 */
export function withFields(bytes: Uint8Array, set: Record<number, Field[]>): Uint8Array {
  const fields: [number, Field][] = [];
  for (const [n, list] of decodeMessage(bytes)) {
    if (n in set) continue;
    for (const f of list) fields.push([n, f]);
  }
  for (const [n, list] of Object.entries(set)) for (const f of list) fields.push([Number(n), f]);
  fields.sort((a, b) => a[0] - b[0]);
  const w = new MessageWriter();
  for (const [n, f] of fields) {
    if (f.wire === 0) w.uint(n, f.value);
    else if (f.wire === 2) w.bytes(n, f.value);
    else w.fixed(n, f.wire, f.value);
  }
  return w.finish();
}

/** A float field's value, as `withFields` takes it (wire 5, little-endian float32). */
export function floatField(value: number): Field {
  return { wire: 5, value: Uint8Array.from(f32Bytes(value)) };
}

/** A repeated float's values, packed as proto3 writes them, as `withFields` takes it. */
export function packedFloatsField(values: number[]): Field {
  return { wire: 2, value: Uint8Array.from(values.flatMap(f32Bytes)) };
}

// fflate's pure-JS UTF-8 rather than TextDecoder, which Hermes may not have.
export function utf8Encode(s: string): Uint8Array {
  return strToU8(s);
}
export function utf8Decode(b: Uint8Array): string {
  return strFromU8(b);
}
