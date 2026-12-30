/**
 * A sync code is the only secret: 120 random bits that both name the stored
 * copy and lock it. The server sees neither the code nor the bets.
 */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // no I, L, O or U, which are easily misread
const LENGTH = 24;

export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(LENGTH));
  return formatCode([...bytes].map((b) => ALPHABET[b % 32]).join(""));
}

export const formatCode = (raw: string) => raw.replace(/(.{4})(?=.)/g, "$1-");

/** Accepts any spacing, case and the usual misreadings; null when it can't be a code. */
export function parseCode(text: string): string | null {
  const raw = text.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return raw.length === LENGTH && [...raw].every((c) => ALPHABET.includes(c)) ? formatCode(raw) : null;
}

export interface SyncKeys {
  id: string;
  key: CryptoKey;
}

export async function deriveKeys(code: string): Promise<SyncKeys> {
  const text = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", text.encode(code.replaceAll("-", "")), "HKDF", false, ["deriveBits", "deriveKey"]);
  const params = (info: string) => ({ name: "HKDF", hash: "SHA-256", salt: text.encode("linescope-sync-v1"), info: text.encode(info) });
  const id = new Uint8Array(await crypto.subtle.deriveBits(params("id"), base, 256));
  const key = await crypto.subtle.deriveKey(params("key"), base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { id: [...id].map((b) => b.toString(16).padStart(2, "0")).join(""), key };
}

const pipe = async (data: BlobPart, stream: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());

export async function seal(value: unknown, key: CryptoKey): Promise<string> {
  const packed = await pipe(JSON.stringify(value), new CompressionStream("gzip"));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, packed));
  let binary = "";
  for (const part of [iv, locked]) for (const b of part) binary += String.fromCharCode(b);
  return btoa(binary);
}

export async function open(sealed: string, key: CryptoKey): Promise<unknown> {
  const bytes = Uint8Array.from(atob(sealed), (c) => c.charCodeAt(0));
  const packed = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return JSON.parse(new TextDecoder().decode(await pipe(packed, new DecompressionStream("gzip"))));
}
