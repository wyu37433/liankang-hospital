import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { day } from "../catalog.js";
import { valid, certified, hash } from "../ledger.js";
import { setTimeout as delay } from "node:timers/promises";
const dir = mkdtempSync(tmpdir() + "/lk-test-");
const port = process.env.TEST_PORT || 39132;
function client() {
  let cookie = "";
  return async (op = "init", args = {}, status = 200) => {
    const response = await fetch("http://127.0.0.1:" + port + "/api/" + op, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hospital": "1",
        cookie,
      },
      body: JSON.stringify(args),
    });
    cookie = response.headers.get("set-cookie")?.split(";")[0] || cookie;
    const data = await response.json();
    if (status !== null)
      assert.equal(response.status, status, op + " " + data.error);
    return data;
  };
}
let app;
async function start() {
  app = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: port, DATA_DIR: dir },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await Promise.race([
    once(app.stdout, "data"),
    once(app, "exit").then(() => {
      throw Error("early exit");
    }),
  ]);
}
async function stop() {
  if (app?.exitCode === null && !app.killed) {
    app.kill();
    await once(app, "exit");
    await delay(180);
  }
}
test(
  "registered accounts, doctor access, ledger and failover",
  { timeout: 20000 },
  async (t) => {
    t.after(stop);
    await start();
    const first = client(),
      second = client(),
      doctor = client(),
      other = client();
    const account = {
      account: "patient1",
      name: "用户甲",
      password: "trial12345",
    };
    await first("register", account);
    await second("register", { ...account, name: "用户乙", account: "user2" });
    const key = (id) => readFileSync(dir + "/doctor-" + id + ".key", "utf8");
    await doctor("physician", { doc: 0, key: key(0) });
    await other("physician", { doc: 1, key: key(1) });
    const slot = { doc: 1, date: day(2), time: "09:30" };
    const racers = await Promise.all([
      first("book", { ...slot, member: "用户甲" }, null),
      second("book", { ...slot, member: "用户乙" }, null),
    ]);
    assert.equal(racers.filter((r) => r.error).length, 1);
    const user = await first("consult", {
      member: "用户甲",
      doc: 0,
      text: "PATIENT_SECRET",
    });
    const id = user.visits[0].id;
    const v = (await doctor()).visits[0];
    assert.equal(v.id, id);
    assert.deepEqual((await other()).visits, []);
    await other("accept", { id, owner: v.owner }, 400);
    await first("accept", { id, asDoctor: true }, 400);
    await second("send", { id, text: "denied" }, 400);
    await doctor("accept", { id, owner: v.owner });
    await doctor("send", { id, owner: v.owner, text: "reply" });
    const chat = (await first()).visits[0];
    assert.equal(chat.messages.at(-1).text, "reply");
    await doctor("finish", { id, owner: v.owner, text: "DEMO_SECRET" });
    await first("send", { id, text: "after close" }, 400);
    const saved = await first(),
      record = saved.records[0];
    const verify = () =>
      execFileSync(
        process.execPath,
        ["verify.js", dir + "/proof.json", dir + "/public-keys.json"],
        { encoding: "utf8", stdio: "pipe" },
      );
    writeFileSync(dir + "/proof.json", JSON.stringify(record));
    assert.match(verify(), /验证通过/);
    writeFileSync(
      dir + "/proof.json",
      JSON.stringify({
        ...record,
        payload: { ...record.payload, body: "altered" },
      }),
    );
    assert.throws(verify);
    assert.equal(
      record.payload.transcript,
      hash(JSON.stringify(chat.messages)),
    );
    assert.equal((await first("verify", { id: record.id })).ok, true);
    await second("verify", { id: record.id }, 400);
    const chain = new DatabaseSync(dir + "/hospital.sqlite", {
      readOnly: true,
    });
    let last;
    for (const { body } of chain
      .prepare("SELECT body FROM blocks ORDER BY h")
      .iterate()) {
      assert(!body.includes("SECRET") && !body.includes("用户"));
      const b = JSON.parse(body);
      assert(valid(b, last) && certified(b, saved.network.keys));
      assert(!certified({ ...b, digest: "0".repeat(64) }, saved.network.keys));
      assert(
        !certified({ ...b, votes: { lab: b.votes.lab } }, saved.network.keys),
      );
      last = b;
    }
    chain.close();
    assert(!readFileSync(dir + "/app.sqlite").includes("DEMO_SECRET"));
    await stop();
    await start();
    const fresh = client();
    await fresh("login", { ...account, password: "incorrect-password" }, 400);
    const reloaded = await fresh("login", account);
    assert.equal(reloaded.records[0].block.id, record.block.id);
    assert.equal((await fresh("verify", { id: record.id })).ok, true);
    if (process.platform === "linux") {
      const children = execFileSync(
        "ps",
        ["--ppid", String(app.pid), "-o", "pid="],
        { encoding: "utf8" },
      )
        .trim()
        .split(/\s+/)
        .map(Number);
      assert.equal(children.length, 3);
      process.kill(children[0], "SIGTERM");
      await delay(150);
      const next = await fresh("book", {
        ...slot,
        time: "14:00",
        member: "用户甲",
      });
      assert.equal(Object.keys(next.records[0].block.votes).length, 2);
      process.kill(children[1], "SIGTERM");
      await delay(150);
      await fresh("book", { ...slot, time: "15:00", member: "用户甲" }, 503);
      await stop();
      await start();
      const recovered = await fresh();
      assert.equal(recovered.bookings.length, next.bookings.length);
      assert.deepEqual(
        (await fresh("verify", { id: next.records[0].id })).copies,
        [true, true, true],
      );
    }
  },
);
