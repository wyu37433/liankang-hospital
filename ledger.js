import { createHash, verify } from "node:crypto";
export const hash = (s) => createHash("sha256").update(s).digest("hex");
export const genesis = "0".repeat(64);
export const blockId = (b) =>
  hash(JSON.stringify(["lk-demo-v1", b.height, b.prev, b.time, b.digest]));
export function valid(b, tip) {
  return (
    b.height === (tip?.height || 0) + 1 &&
    b.prev === (tip?.id || genesis) &&
    /^[a-f0-9]{64}$/.test(b.digest) &&
    b.id === blockId(b)
  );
}
export function certified(b, keys) {
  return (
    b.id === blockId(b) &&
    Object.entries(b.votes).filter(
      ([member, sig]) =>
        Object.hasOwn(keys, member) &&
        verify(
          null,
          Buffer.from(b.id),
          keys[member],
          Buffer.from(sig, "base64"),
        ),
    ).length >= 2
  );
}
