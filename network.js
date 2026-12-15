import { writeFileSync } from "node:fs";
import { fork } from "node:child_process";
import { hash, genesis, certified, valid, blockId } from "./ledger.js";
import { randomBytes } from "node:crypto";

function connect(path, name) {
  return new Promise((resolve, reject) => {
    const child = fork("./validator.js", [path + "/" + name]);
    let seq = 0;
    const waiting = new Map();
    const node = {
      name,
      online: true,
      call(op, data) {
        if (!node.online) return Promise.resolve(false);
        return new Promise((done) => {
          const id = ++seq;
          const timer = setTimeout(() => {
            waiting.delete(id);
            node.online = false;
            done(false);
          }, 4000);
          waiting.set(id, (r) => {
            clearTimeout(timer);
            done(r);
          });
          child.send({ seq: id, op, data });
        });
      },
    };
    child.on("exit", () => {
      node.online = false;
      reject(Error(name + " exited"));
    });
    child.on("message", ({ pub, seq, result }) => {
      if (pub) {
        node.pub = pub;
        resolve(node);
      } else {
        waiting.get(seq)?.(result);
        waiting.delete(seq);
      }
    });
  });
}
export async function consortium(db, path) {
  const nodes = await Promise.all(
    ["hospital", "lab", "pharmacy"].map((n) => connect(path, n)),
  );
  const keys = Object.fromEntries(nodes.map((n) => [n.name, n.pub]));
  db.exec(
    "CREATE TABLE IF NOT EXISTS ledger(h INTEGER PRIMARY KEY,block TEXT); CREATE TABLE IF NOT EXISTS pending(h INTEGER PRIMARY KEY,block TEXT)",
  );
  let tip;
  const blocks = [];
  for (const row of db
    .prepare("SELECT block FROM ledger ORDER BY h")
    .iterate()) {
    const b = JSON.parse(row.block);
    if (!valid(b, tip) || !certified(b, keys))
      throw Error("invalid coordinator ledger");
    blocks.push((tip = b));
  }
  await Promise.all(
    nodes.map(async (n) => {
      const last = await n.call("init", keys);
      if (!last || (last.height && blocks[last.height - 1]?.id !== last.id))
        throw Error("invalid replica: " + n.name);
      for (const b of blocks.slice(last.height))
        if (!(await n.call("commit", b))) throw Error("sync failure");
    }),
  );
  async function commit(b) {
    const replies = await Promise.all(nodes.map((n) => n.call("vote", b)));
    b.votes = Object.fromEntries(
      nodes.flatMap((n, i) => (replies[i] ? [[n.name, replies[i]]] : [])),
    );
    if (!certified(b, keys)) throw Error("quorum unavailable");
    db.exec("BEGIN");
    db.prepare("INSERT INTO ledger VALUES (?,?)").run(
      b.height,
      JSON.stringify(b),
    );
    db.prepare("DELETE FROM pending WHERE h=?").run(b.height);
    db.exec("COMMIT");
    tip = b;
    await Promise.all(
      nodes.map(async (n) => {
        if (!(await n.call("commit", b))) n.online = false;
      }),
    );
  }
  // Recover the exact proposal after a crash without allowing a second vote.
  async function recover() {
    const row = db.prepare("SELECT block FROM pending").get();
    if (row) await commit(JSON.parse(row.block));
  }
  await recover();
  writeFileSync(path + "/public-keys.json", JSON.stringify(keys, null, 2));
  return {
    status: () => ({
      height: tip?.height || 0,
      nodes: nodes.map((n) => n.online),
      keys,
    }),
    async add(payload) {
      if (nodes.filter((n) => n.online).length < 2)
        throw Error("quorum unavailable");
      await recover();
      const salt = randomBytes(32).toString("hex");
      const b = {
        height: (tip?.height || 0) + 1,
        prev: tip?.id || genesis,
        time: Date.now(),
        digest: hash(salt + JSON.stringify(payload)),
      };
      b.id = blockId(b);
      db.prepare("INSERT INTO pending VALUES (?,?)").run(
        b.height,
        JSON.stringify(b),
      );
      await commit(b);
      return { salt, block: b };
    },
    async check({ salt, block, payload }) {
      const copies = await Promise.all(
        nodes.map((n) => n.call("check", block)),
      );
      return {
        copies,
        ok:
          copies.filter(Boolean).length >= 2 &&
          certified(block, keys) &&
          block.digest === hash(salt + JSON.stringify(payload)),
      };
    },
  };
}
