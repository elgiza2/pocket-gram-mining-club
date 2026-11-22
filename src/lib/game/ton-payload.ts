/**
 * Builds the base64 BOC for a plain TON text comment (op = 0 + UTF-8 text) so the
 * wallet attaches our memo to the transfer. Single-cell, so the memo must be short.
 */
function crc32c(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i]!;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0x82f63b78 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toBase64(bytes: Uint8Array) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin);
}

export function commentPayload(text: string) {
  const body = new TextEncoder().encode(text);
  if (body.length > 120) throw new Error("Comment too long");
  const data = new Uint8Array(4 + body.length);
  data.set(body, 4);
  const cell = new Uint8Array(2 + data.length);
  cell[0] = 0; // d1: no refs, ordinary cell
  cell[1] = data.length * 2; // d2: full bytes only
  cell.set(data, 2);

  const header = [0xb5, 0xee, 0x9c, 0x72, 0x41, 0x01, 0x01, 0x01, 0x00, cell.length, 0x00];
  const out = new Uint8Array(header.length + cell.length + 4);
  out.set(header, 0);
  out.set(cell, header.length);
  const crc = crc32c(out.subarray(0, header.length + cell.length));
  const o = header.length + cell.length;
  out[o] = crc & 0xff;
  out[o + 1] = (crc >>> 8) & 0xff;
  out[o + 2] = (crc >>> 16) & 0xff;
  out[o + 3] = (crc >>> 24) & 0xff;
  return toBase64(out);
}

export function toNano(gram: number) {
  return BigInt(Math.round(gram * 1e9)).toString();
}

export function tonTransferLink(address: string, gram: number, memo: string) {
  return `ton://transfer/${address}?amount=${toNano(gram)}&text=${encodeURIComponent(memo)}`;
}
