// One identity, durable vote lock and ledger per validator. Only commitments cross IPC.
import { sign, generateKeyPairSync, createPublicKey } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { certified, valid } from "./ledger.js";
const file = process.argv[2];
if (!existsSync(file + ".key"))
  writeFileSync(
    file + ".key",
    generateKeyPairSync("ed25519").privateKey.export({
      format: "pem",
      type: "pkcs8",
    }),
    { mode: 0o600 },
  );
const key = readFileSync(file + ".key");
const db = new DatabaseSync(file + ".sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS blocks(h INTEGER PRIMARY KEY, body TEXT); CREATE TABLE IF NOT EXISTS votes(h INTEGER PRIMARY KEY,id TEXT)",
);
const get = (h) =>
  JSON.parse(
    db.prepare("SELECT body FROM blocks WHERE h=?").get(h)?.body || "null",
  );
let tip, keys;
process.on("message", ({ seq, op, data: b }) => {
  let result = false;
  try {
    if (op === "init") {
      keys = b;
      for (const { body } of db
        .prepare("SELECT body FROM blocks ORDER BY h")
        .iterate()) {
        const next = JSON.parse(body);
        if (!valid(next, tip) || !certified(next, keys))
          throw Error("invalid ledger");
        tip = next;
      }
      result = tip || { height: 0 };
    } else if (op === "vote" && valid(b, tip)) {
      db.prepare("INSERT OR IGNORE INTO votes VALUES (?,?)").run(
        b.height,
        b.id,
      );
      if (
        db.prepare("SELECT id FROM votes WHERE h=?").get(b.height).id === b.id
      )
        result = sign(null, Buffer.from(b.id), key).toString("base64");
    } else if (op === "commit" && valid(b, tip) && certified(b, keys)) {
      db.prepare("INSERT INTO blocks VALUES (?,?)").run(
        b.height,
        JSON.stringify(b),
      );
      tip = b;
      result = true;
    } else if (op === "check") {
      const record = get(b.height);
      result = record?.id === b.id && certified(record, keys);
    }
  } catch (e) {
    console.error(e.message);
  }
  process.send({ seq, result });
});
process.on("disconnect", () => process.exit());
process.send({
  pub: createPublicKey(key).export({ format: "pem", type: "spki" }),
});
