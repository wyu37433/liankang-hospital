import express from "express";
import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  randomUUID as uuid,
  createCipheriv,
  createDecipheriv,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync, existsSync, writeFileSync, readFileSync } from "node:fs";
import { consortium } from "./network.js";
import { hash } from "./ledger.js";
import { docs, packages, day, slots, future } from "./catalog.js";
const dir = process.env.DATA_DIR || "data";
mkdirSync(dir, { recursive: true, mode: 0o700 });
function secret(name) {
  const path = dir + "/" + name;
  if (!existsSync(path))
    writeFileSync(path, randomBytes(32).toString("hex"), { mode: 0o600 });
  return readFileSync(path, "utf8").trim();
}
const key = Buffer.from(secret("storage.key"), "hex");
const doctors = docs.map((d) => secret("doctor-" + d.id + ".key"));
function seal(data) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(data)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}
function open(buf) {
  const cipher = createDecipheriv("aes-256-gcm", key, buf.slice(0, 12));
  cipher.setAuthTag(buf.slice(12, 28));
  return JSON.parse(
    Buffer.concat([cipher.update(buf.slice(28)), cipher.final()]),
  );
}
const db = new DatabaseSync(dir + "/app.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,account TEXT UNIQUE,salt TEXT,password BLOB,state BLOB); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner TEXT,expires INTEGER)",
);
const chain = await consortium(db, dir);
const app = express();
const publicDemo = process.env.PUBLIC_DEMO === "1";
if (publicDemo) {
  // The portfolio proxy passes only the connection address, never a client-provided chain.
  app.set("trust proxy", "loopback");
  function clearExpiredDemos() {
    db.prepare("DELETE FROM sessions WHERE expires <= ?").run(Date.now());
    db.exec("DELETE FROM users WHERE account IS NULL AND NOT EXISTS (SELECT 1 FROM sessions WHERE owner=users.id)");
  }
  clearExpiredDemos();
  setInterval(clearExpiredDemos, 3600000).unref();
}
app.use((req, res, next) => {
  res
    .set("X-Content-Type-Options", "nosniff")
    .set("Referrer-Policy", "no-referrer")
    .set(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'",
    );
  next();
});
app.use(express.static("dist"));
app.use("/api", express.json({ limit: "1mb" }));
const expect = (v, msg = "请求内容有误") => {
  if (!v) throw Object.assign(Error(msg), { safe: true });
};
function str(v, max = 500) {
  expect(
    typeof v === "string" && v.trim() && v.length <= max,
    "请检查必填内容与长度",
  );
  return v.trim();
}
const load = (id) =>
  open(db.prepare("SELECT state FROM users WHERE id=?").get(id).state);
const registered = () =>
  db
    .prepare("SELECT id,state FROM users WHERE account IS NOT NULL")
    .all()
    .map((r) => [r.id, open(r.state)]);
async function record(u, kind, title, member, body, extra = {}) {
  const payload = { kind, title, member, body, ...extra };
  const proof = await chain.add(payload);
  const item = { id: uuid(), payload, ...proof };
  u.records.unshift(item);
  return item.id;
}
function bill(u, title, member, fee, ref) {
  const item = {
    id: uuid(),
    title,
    member,
    fee,
    ref,
    time: Date.now(),
    status: "待缴费",
  };
  u.bills.unshift(item);
  return item;
}
async function booking(u, doc, member, date, time, paid = false) {
  const item = { id: uuid(), doc, member, date, time, status: "待就诊" };
  const d = docs[doc];
  item.proof = await record(
    u,
    "挂号凭证",
    d.dept + " · " + d.name,
    member,
    date + " " + time + " 门诊楼 " + (doc + 2) + " 层",
    { booking: item.id },
  );
  u.bookings.unshift(item);
  const b = bill(u, d.dept + "挂号费", member, d.fee, item.id);
  if (paid) await pay(u, b);
}
async function pay(u, b) {
  expect(b?.status === "待缴费", "当前账单不可支付");
  b.status = "已缴费";
  b.proof = await record(
    u,
    "电子票据",
    b.title,
    b.member,
    "模拟支付成功，金额 ¥" + b.fee + ".00",
    { order: b.id },
  );
}
async function create(name, demo) {
  const u = {
    demo,
    members: [{ name, relation: "本人" }],
    bookings: [],
    bills: [],
    visits: [],
    records: [],
    orders: [],
    feedback: [],
    metrics: [],
    read: 0,
  };
  if (demo) {
    await record(
      u,
      "电子病历",
      "全科门诊复诊",
      name,
      "示例病历 · 常规随访，建议记录日常健康指标。",
    );
    await record(
      u,
      "电子处方",
      "门诊药房 · 示例处方",
      name,
      "演示药品 A × 1 盒（无临床效力）",
    );
    await booking(u, 0, name, day(1), "09:30", true);
    await record(
      u,
      "检查报告",
      "血常规检验报告",
      name,
      "检验科 · 静脉血\n\n白细胞计数　6.4 × 10⁹/L\n血红蛋白　　132 g/L\n血小板计数　232 × 10⁹/L\n\n演示数据，请以医生解读为准。",
    );
    bill(u, "血常规检验费", name, 25);
  }
  return u;
}
function busy(u) {
  return (u.demo ? [u] : registered().map(([, p]) => p)).flatMap((p) =>
    p.bookings
      .filter((b) => b.status !== "已取消" && b.date >= day())
      .map((b) => [b.doc, b.date, b.time].join("/")),
  );
}
function patientState(owner) {
  const patient = load(owner);
  return { ...patient, publicDemo, busy: busy(patient), network: chain.status() };
}
const limits = new Map();
function rate(k, n) {
  const now = Date.now();
  let r = limits.get(k);
  if (!r || now > r.until) {
    r = { until: now + 60000, count: 0 };
    limits.set(k, r);
  }
  expect(++r.count <= n, "操作频繁，请稍后重试");
}
const passwordHash = promisify(scrypt);
async function api(req, res) {
  const { body: a } = req,
    op = req.params.op;
  expect(
    req.is("application/json") &&
      req.headers["x-hospital"] === "1" &&
      a &&
      typeof a === "object",
  );
  if (publicDemo)
    expect(!["register","login","logout","physician"].includes(op), "公开演示仅开放虚构会话");
  const token = hash(
    req.headers.cookie?.match(/(?:^|; *)lk=([a-f0-9]+)/)?.[1] || "",
  );
  let owner = db
    .prepare("SELECT owner FROM sessions WHERE token=? AND expires>?")
    .get(token, Date.now())?.owner;
  function session(id) {
    const t = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM sessions WHERE token=? OR expires<?").run(
      token,
      Date.now(),
    );
    db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
      hash(t),
      id,
      Date.now() + 86400000,
    );
    res.cookie("lk", t, {
      httpOnly: true,
      path: process.env.COOKIE_PATH || "/",
      secure: req.secure || req.headers["x-forwarded-proto"] === "https",
      sameSite: "lax",
      maxAge: 86400000,
    });
    owner = id;
  }
  if (
    ["login", "register", "logout", "physician"].includes(op) ||
    (!owner && op === "init")
  ) {
    rate(req.ip, 35);
    if (op === "physician") {
      expect(
        Number.isInteger(a.doc) &&
          docs[a.doc] &&
          timingSafeEqual(
            Buffer.from(hash(str(a.key, 100))),
            Buffer.from(hash(doctors[a.doc])),
          ),
        "医生密钥错误",
      );
      session("doc:" + a.doc);
    } else if (op === "login" || op === "register") {
      const acct = hash(str(a.account, 60));
      const row = db.prepare("SELECT * FROM users WHERE account=?").get(acct);
      const pass = str(a.password, 128);
      expect(pass.length >= 8, "密码最少 8 位");
      const salt = row?.salt || uuid();
      const digest = await passwordHash(pass, salt, 64);
      if (op === "register") {
        expect(!row, "账号已存在");
        const id = uuid();
        db.prepare("INSERT INTO users VALUES(?,?,?,?,?)").run(
          id,
          acct,
          salt,
          digest,
          seal(await create(str(a.name, 16), false)),
        );
        session(id);
      } else {
        expect(row && timingSafeEqual(row.password, digest), "账号或密码错误");
        session(row.id);
      }
    } else {
      const id = uuid();
      db.prepare("INSERT INTO users(id,state) VALUES(?,?)").run(
        id,
        seal(await create("林晓雨", true)),
      );
      session(id);
    }
  }
  if (!owner) return res.status(401).json({ error: "登录过期，请刷新页面" });
  const physician = owner.startsWith("doc:");
  const docId = physician ? Number(owner.slice(4)) : null;
  const state = () =>
    physician
      ? {
          physician: true,
          docId,
          visits: registered().flatMap(([id, p]) =>
            p.visits
              .filter((v) => v.doc === docId)
              .map((v) => ({
                ...v,
                owner: id,
                shared: p.records.find((r) => r.id === v.share)?.payload,
              })),
          ),
          bookings: registered().flatMap(([, p]) =>
            p.bookings.filter((b) => b.doc === docId),
          ),
        }
      : patientState(owner);
  if (["init", "login", "register", "logout", "physician"].includes(op))
    return state();
  rate(owner, 150);
  if (publicDemo) rate("write:" + req.ip, 120);
  let target = owner;
  if (physician) {
    expect(["accept", "send", "finish", "report"].includes(op));
    target = str(a.owner, 50);
    expect(
      db
        .prepare("SELECT id FROM users WHERE id=? AND account IS NOT NULL")
        .get(target),
    );
  }
  const u = load(target);
  const isDoc = physician || (u.demo && a.asDoctor === true);
  const member = a.member;
  if (["book", "consult", "package", "metric"].includes(op))
    expect(u.members.some((m) => m.name === member));
  const v = u.visits.find((i) => i.id === a.id);
  if (
    ["send", "accept", "finish", "share", "report", "review", "close"].includes(
      op,
    )
  )
    expect(v && (!physician || v.doc === docId), "无权访问该问诊");
  const b = u.bookings.find((i) => i.id === a.id);
  const p = u.records.find((i) => i.id === a.id);
  switch (op) {
    case "verify": {
      expect(p);
      const result = await chain.check(p);
      if (p.payload.transcript) {
        const visit = u.visits.find((i) => i.id === p.payload.visit);
        result.transcript =
          !!visit &&
          hash(JSON.stringify(visit.messages)) === p.payload.transcript;
        result.ok = result.ok && result.transcript;
      }
      return result;
    }
    case "read":
      u.read = Date.now();
      break;
    case "member": {
      const name = str(a.name, 16);
      expect(
        !u.members.some((m) => m.name === name) && u.members.length < 10,
        "姓名已存在或已达上限",
      );
      u.members.push({ name, relation: str(a.relation, 8) });
      break;
    }
    case "book":
      expect(
        Number.isInteger(a.doc) &&
          docs[a.doc] &&
          slots.includes(a.time) &&
          Array.from({ length: 7 }, (_, i) => day(i)).includes(a.date) &&
          /^\d{4}-\d\d-\d\d$/.test(a.date) &&
          future(a.date, a.time),
        "请选择未来七天内有效时段",
      );
      expect(
        !busy(u).includes([a.doc, a.date, a.time].join("/")),
        "该时段已约满，请刷新重试",
      );
      await booking(u, a.doc, member, a.date, a.time);
      break;
    case "cancel": {
      expect(b?.status === "待就诊" && future(b.date, b.time), "当前无法取消");
      const fee = u.bills.find((i) => i.ref === b.id);
      b.status = "已取消";
      fee.status = fee.status === "已缴费" ? "已退款" : "已取消";
      await record(
        u,
        "退号凭证",
        docs[b.doc].dept + "退号",
        b.member,
        b.date + " " + b.time + " · " + fee.status,
        { booking: b.id },
      );
      break;
    }
    case "queue":
      expect(
        b?.status === "待就诊" &&
          b.date === day() &&
          u.bills.some((i) => i.ref === b.id && i.status === "已缴费"),
        "请在就诊当天完成缴费后签到",
      );
      b.status = "已签到";
      b.number = slots.indexOf(b.time) + 1;
      break;
    case "pay":
      await pay(
        u,
        u.bills.find((i) => i.id === a.id),
      );
      break;
    case "consult": {
      expect(Number.isInteger(a.doc) && docs[a.doc]);
      const message = str(a.text, 1500);
      u.visits.unshift({
        id: uuid(),
        doc: a.doc,
        member,
        status: "待接诊",
        messages: [{ text: message, doctor: false, time: Date.now() }],
      });
      break;
    }
    case "share":
      expect(
        ["待接诊", "问诊中"].includes(v.status) &&
          (!a.share ||
            u.records.some(
              (r) =>
                r.id === a.share &&
                r.payload.member === v.member &&
                ["检查报告", "电子病历"].includes(r.payload.kind),
            )),
      );
      v.share = a.share || null;
      break;
    case "accept":
      expect(isDoc && v.status === "待接诊");
      v.status = "问诊中";
      break;
    case "send": {
      expect(
        v.status === "问诊中" || (!isDoc && v.status === "待接诊"),
        "请检查接诊状态",
      );
      const image = a.image || "";
      expect(
        typeof image === "string" &&
          image.length < 600000 &&
          (!image ||
            /^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(image)),
        "仅支持小于 430KB 的 JPG、PNG 或 WebP 图片",
      );
      expect(v.messages.length < 150, "对话过长，请重新问诊");
      v.messages.push({
        time: Date.now(),
        text: image ? "" : str(a.text, 1500),
        image,
        doctor: isDoc,
      });
      break;
    }
    case "report":
      expect(isDoc && v.status === "问诊中");
      await record(
        u,
        "检查报告",
        str(a.title, 60),
        v.member,
        str(a.text, 1500),
        { visit: v.id, doc: v.doc },
      );
      break;
    case "close":
      expect(v.status === "待接诊");
      v.status = "已取消";
      v.share = null;
      break;
    case "finish": {
      expect(isDoc && v.status === "问诊中");
      const title = docs[v.doc].dept + " · " + docs[v.doc].name;
      v.summary = str(a.text, 1500);
      v.proof = await record(u, "电子病历", title, v.member, v.summary, {
        visit: v.id,
        transcript: hash(JSON.stringify(v.messages)),
      });
      if (a.rx?.trim())
        await record(u, "电子处方", title, v.member, str(a.rx, 500), {
          visit: v.id,
        });
      v.status = "已结束";
      v.share = null;
      break;
    }
    case "review":
      expect(
        v.status === "已结束" &&
          !v.rating &&
          [1, 2, 3, 4, 5].includes(a.rating),
      );
      v.rating = a.rating;
      break;
    case "order":
      expect(["到院自取", "配送到家"].includes(a.method));
      if (a.method === "配送到家") str(a.address, 100);
      expect(
        p?.payload.kind === "电子处方" && !u.orders.some((o) => o.id === a.id),
      );
      u.orders.unshift({
        id: a.id,
        method: str(a.method, 50),
        time: Date.now(),
        address: a.address ? str(a.address, 100) : "",
      });
      break;
    case "package": {
      expect(Number.isInteger(a.item) && packages[a.item]);
      const [name, fee] = packages[a.item];
      if (a.item !== 2)
        expect(
          Array.from({ length: 6 }, (_, i) => day(i + 1)).includes(a.date),
        );
      bill(
        u,
        name + " · " + (a.item === 2 ? str(a.number, 20) : a.date),
        member,
        fee,
        uuid(),
      );
      break;
    }
    case "metric":
      u.metrics.unshift({ member, time: Date.now(), text: str(a.text, 200) });
      break;
    case "feedback":
      u.feedback.unshift({ text: str(a.text), time: Date.now(), id: uuid() });
      break;
    default:
      expect(false);
  }
  if (publicDemo && op === "send" && a.image)
    expect(JSON.stringify(u).length < 6000000, "本次演示的图片空间已满");
  db.prepare("UPDATE users SET state=? WHERE id=?").run(seal(u), target);
  return state();
}
// Serialize state transitions, including the slot check and proof commit.
let tail = Promise.resolve();
app.post("/api/:op", (req, res) => {
  res.set("Cache-Control", "no-store");
  tail = tail
    .then(async () => {
      const out = await api(req, res);
      if (!res.headersSent) res.json(out);
    })
    .catch((e) => {
      if (!e.safe) console.error(e.message);
      if (!res.headersSent)
        res
          .status(e.safe ? 400 : 503)
          .json({ error: e.safe ? e.message : "服务暂不可用，请稍后重试" });
    });
});
app.listen(process.env.PORT || 3000, "127.0.0.1", () =>
  console.log("链康医院已启动"),
);
