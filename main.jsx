import React, { useEffect, useState as use, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Pill,
  Star,
  X,
  Printer,
  Building2,
  Headphones,
  UserRound,
  CirclePlay,
} from "lucide-react";
import {
  Activity,
  Bell,
  BookText,
  CalendarDays,
  ClipboardCheck,
  Compass,
  Download,
  FilePenLine,
  FileText,
  HeartPulse,
  MapPin,
  MessageCircleMore,
  MessageSquareMore,
  ReceiptText,
  Search,
  ShieldCheck,
  Stethoscope,
  Users,
  Wallet,
} from "./AnimatedIcons";
import { day, docs, packages, slots, future, stamp } from "./catalog";
import "./style.css";
import { Inbox } from "./Inbox";
import { MotionTabs } from "./MotionTabs";
import "./motion.css";
import { Intro } from "./Intro";
import { PageTransition } from "./PageTransition";
import { SoundMenu, useSound } from "./Sound";

const nav = ["首页", "预约挂号", "在线问诊", "健康档案", "便民服务"];
const primary = [
  ["预约挂号", "选科室 · 约医生"],
  ["在线问诊", "足不出户问医生"],
  ["报告查询", "检验检查结果"],
  ["在线缴费", "快速缴纳费用"],
];
const services = [
  ["我的预约", CalendarDays],
  ["我的问诊", MessageSquareMore],
  ["报告查询", ClipboardCheck],
  ["在线缴费", Wallet],
  ["电子病历", FilePenLine],
  ["电子处方", Pill],
  ["电子票据", ReceiptText],
  ["就诊人管理", Users],
  ["体检预约", HeartPulse],
  ["住院服务", Building2],
  ["健康记录", Activity],
  ["联盟链存证", ShieldCheck],
  ["就医指南", MapPin],
  ["健康科普", BookText],
  ["意见反馈", Headphones],
  ["导诊助手", Compass],
  ["医生工作台", Stethoscope],
];
const kinds = {
  报告查询: "检查报告",
  电子病历: "电子病历",
  电子处方: "电子处方",
  电子票据: "电子票据",
};
const names = ["链康医院", "检验中心", "中心药房"];
const tabs = ["全部", "内科", "外科", "儿科", "妇科", "皮肤科", "眼科"];
const route = () => decodeURIComponent(location.hash.slice(1)) || "首页";
const go = (name) => {
  location.hash = name;
};
const cx = (...a) => a.filter(Boolean).join(" ");
function Face({ id = 8, size = 56 }) {
  return (
    <span
      className="face"
      style={{
        width: size,
        height: size,
        backgroundPosition:
          (id % 3) * 50 + "% " + Math.floor(id / 3) * 50 + "%",
      }}
    />
  );
}
function Empty({ children = "暂无相关记录" }) {
  return (
    <div className="empty">
      <ClipboardCheck size={36} />
      {children}
    </div>
  );
}
function More({ children = "查看全部", onClick }) {
  return (
    <button className="more" onClick={onClick}>
      {children}
      <ChevronRight size={16} />
    </button>
  );
}
function Head({ children, action }) {
  return (
    <div className="between head">
      <h2>{children}</h2>
      {action}
    </div>
  );
}
function Label({ children }) {
  return <span className="label">{children}</span>;
}
function Dialog({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div className="dialog">
        <Head
          action={
            <button aria-label="关闭" onClick={close}>
              <X />
            </button>
          }
        >
          {title}
        </Head>
        {children}
      </div>
    </dialog>
  );
}
async function request(op, data = {}) {
  const res = await fetch(import.meta.env.BASE_URL + "api/" + op, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hospital": "1" },
    body: JSON.stringify(data),
  });
  if (!res.headers.get("content-type")?.includes("json"))
    throw Error("服务暂不可用");
  const json = await res.json();
  if (!res.ok) throw Error(json.error);
  return json;
}
function SearchBox({ value = "", submit }) {
  return (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.target.q.value.trim());
      }}
    >
      <Search size={21} />
      <input
        name="q"
        type="search"
        defaultValue={value}
        placeholder="搜索科室、医生、症状或服务"
        aria-label="搜索"
      />
      <button className="btn">搜索</button>
    </form>
  );
}
function Hero({ name, search }) {
  const hour = +stamp(Date.now()).slice(11, 13);
  return (
    <section className="hero">
      <div className="landscape" />
      <div className="intro">
        <h1>
          {hour < 6
            ? "夜深了"
            : hour < 12
              ? "上午好"
              : hour < 14
                ? "中午好"
                : hour < 18
                  ? "下午好"
                  : "晚上好"}
          ，{name}
          <svg width="44" height="40" viewBox="0 0 48 42" aria-hidden>
            <circle cx="23" cy="21" r="11" fill="#ffbf3c" />
            {Array.from({ length: 8 }, (_, i) => (
              <path
                key={i}
                stroke="#ffb637"
                strokeWidth="3"
                strokeLinecap="round"
                d="M23 6V2"
                transform={"rotate(" + i * 45 + " 23 21)"}
              />
            ))}
            <path
              d="M20 37a6 6 0 010-12 10 10 0 0119-1 6.6 6.6 0 010 13Z"
              fill="white"
            />
          </svg>
        </h1>
        <SearchBox submit={search} />
        <div className="hot">
          热门搜索
          {["感冒发热", "皮肤科", "儿科", "体检预约"].map((t) => (
            <button key={t} onClick={() => search(t)}>
              {t}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
function Doctors({ mode = "在线问诊", query = "", popup, home = false }) {
  const [tab, choose] = use("全部");
  const list = docs.filter(
    (d) =>
      (tab === "全部" ||
        (tab === "外科" ? d.dept === "骨科" : d.dept.includes(tab))) &&
      [d.name, d.field, d.rank, d.dept].join("").includes(query),
  );
  return (
    <>
      {!query && (
        <MotionTabs items={tabs} active={tab} choose={choose} label="选择科室" />
      )}
      {!list.length && (
        <Empty>
          暂无匹配医生，请尝试其他关键词
          <button className="outline" onClick={() => go("导诊助手")}>
            查看导诊助手
          </button>
        </Empty>
      )}
      {list.slice(0, home ? 4 : 8).map((d) => (
        <div key={d.id} className="doctor">
          <button className="row profile" onClick={() => popup("医生详情", d)}>
            <Face id={d.id} size={72} />
            <div>
              <div className="line">
                <b>{d.name}</b>
                {d.rank}
                <i />
                {d.dept}
              </div>
              <div className="skill">擅长：{d.field}</div>
              <div className="row rating">
                <strong>
                  <Star size={14} fill="currentColor" />
                  {d.star}
                </strong>
                <i />
                接诊 {d.count} 人次
              </div>
            </div>
          </button>
          <button className="outline" onClick={() => popup(mode, d)}>
            {mode === "预约挂号" ? "预约挂号" : "立即问诊"}
          </button>
        </div>
      ))}
    </>
  );
}
function Auth({ act }) {
  const [tab, choose] = use("登录");
  return (
    <>
      <MotionTabs items={["登录","注册","医生登录"]} active={tab} choose={choose} label="登录方式" />
      <form
        className="stack"
        key={tab}
        onSubmit={(e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.target));
          act(
            tab === "注册"
              ? "register"
              : tab === "登录"
                ? "login"
                : "physician",
            { ...f, doc: +f.doc },
            "登录成功",
            "首页",
          );
        }}
      >
        <small>
          切换账号将退出当前会话。演示空间退出后无法找回，请仅使用虚构信息。
        </small>
        {tab === "医生登录" ? (
          <>
            <select name="doc">
              {docs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} · {d.dept}
                </option>
              ))}
            </select>
            <input
              required
              type="password"
              name="key"
              placeholder="医生专属密钥"
            />
          </>
        ) : (
          <>
            {tab === "注册" && (
              <input
                required
                name="name"
                placeholder="就诊人姓名"
                maxLength="16"
              />
            )}
            <input
              required
              name="account"
              placeholder="账号"
              autoComplete="username"
            />
            <input
              required
              type="password"
              name="password"
              minLength={8}
              placeholder="密码（至少8位）"
            />
          </>
        )}
        <button className="btn">{tab}</button>
      </form>
    </>
  );
}
function Booking({ d, u, memberSelect, act }) {
  const [date, setDate] = use(day(1)),
    [time, setTime] = use("");
  return (
    <div className="stack">
      <div className="row">
        <Face id={d.id} />
        <b>{d.name}</b>
        {d.dept} · {d.rank}
      </div>
      {memberSelect}
      <b>选择日期</b>
      <div className="dates">
        {Array.from({ length: 7 }, (_, i) => (
          <button
            key={i}
            className={date === day(i) ? "selected" : ""}
            onClick={() => {
              setDate(day(i));
              setTime("");
            }}
          >
            {i === 0
              ? "今天"
              : i === 1
                ? "明天"
                : "周" + "日一二三四五六"[new Date(day(i)).getUTCDay()]}
            <br />
            {day(i).slice(5).replace("-", "/")}
          </button>
        ))}
      </div>
      <b>选择门诊时段</b>
      <div className="dates times">
        {slots.map((t) => (
          <button
            key={t}
            disabled={
              !future(date, t) || u.busy.includes([d.id, date, t].join("/"))
            }
            onClick={() => setTime(t)}
            className={time === t ? "selected" : ""}
          >
            {t}
          </button>
        ))}
      </div>
      <small>
        门诊楼 {d.id + 2} 层 · 预约后请在就诊前缴费，到院当天可线上签到。
      </small>
      <button
        className="btn"
        disabled={!time}
        onClick={() =>
          act(
            "book",
            { doc: d.id, date, time },
            "预约成功，请完成缴费",
            "我的预约",
          )
        }
      >
        确认预约 · ¥{d.fee}
      </button>
    </div>
  );
}
function downloadJSON(filename, value) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 500);
}
function Record({ r, u, popup, act }) {
  const [result, set] = use(null);
  const { payload: p, block: b } = r;
  const order = u.orders.find((o) => o.id === r.id);
  async function check() {
    try {
      const v = await request("verify", { id: r.id });
      const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(r.salt + JSON.stringify(p)),
      );
      const digest = Array.from(new Uint8Array(bytes), (x) =>
        x.toString(16).padStart(2, "0"),
      ).join("");
      set({ ...v, ok: v.ok && digest === b.digest });
    } catch {
      set({ error: true });
    }
  }
  return (
    <div className="stack">
      <h3>{p.title}</h3>
      <small>
        {p.member} · {stamp(b.time)} · 演示凭证
      </small>
      <div className="note pre">{p.body}</div>
      {p.kind === "电子处方" &&
        (order ? (
          <Label>{order.method}申请已记录 · 模拟订单</Label>
        ) : (
          <button
            className="btn"
            onClick={() => popup("取药申请", { id: r.id })}
          >
            申请取药
          </button>
        ))}
      <div className="proof">
        <b className="row">
          <ShieldCheck size={19} />
          联盟链存证 · 区块 #{b.height}
        </b>
        <small>数据摘要 SHA-256</small>
        <code>{b.digest}</code>
        <small>区块哈希</small>
        <code>{b.id}</code>
        <details>
          <summary>查看前序哈希和节点签名</summary>
          <code>{b.prev}</code>
          {Object.entries(b.votes).map(([n, s], i) => (
            <div key={n}>
              {n}
              <code>{s}</code>
            </div>
          ))}
        </details>
        {result && (
          <div className={result.ok ? "good" : "error"}>
            {result.error
              ? "验证服务不可用"
              : result.ok
                ? "验证通过 · 摘要和签名一致"
                : "验证失败，请核对记录"}
            <br />
            {result.transcript && (
              <>
                对话记录摘要一致
                <br />
              </>
            )}
            {result.copies?.map((v, i) => names[i] + (v ? " ✓ " : " × "))}
          </div>
        )}
      </div>
      <button
        className="more"
        onClick={() => downloadJSON("record-" + b.height + ".json", r)}
      >
        <Download size={16} />
        导出含个人信息的凭证（JSON）
      </button>
      <div className="row actions">
        <button className="outline" onClick={() => window.print()}>
          <Printer size={16} />
          打印 / PDF
        </button>
        <button className="btn" onClick={check}>
          <ShieldCheck size={17} />
          验证存证
        </button>
      </div>
    </div>
  );
}
function App() {
  const [intro, setIntro] = use(() =>
    route() === "首页" && !matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "start" : null
  );
  const [page, routeTo] = use(route),
    [u, update] = use(null),
    [modal, pop] = use(null),
    [menu, toggle] = use(""),
    [msg, tip] = use(""),
    [person, select] = use(""),
    [filter, apply] = use("全部"),
    [failure, fail] = use("");
  const lock = useRef(false),
    version = useRef(0),
    timer = useRef();
  const [path, id] = page.split("/");
  const desk =
    !!u?.physician || (!!u?.demo && ["医生工作台", "接诊"].includes(path));
  const showingIntro = !!intro && !desk && path === "首页";
  const sound = useSound(!!u && !showingIntro);
  const popup = (title, data) => {
      sound.cue("open");
      toggle("");
      pop({ title, data });
    },
    close = () => pop(null);
  function notify(s) {
    clearTimeout(timer.current);
    tip(s);
    timer.current = setTimeout(() => tip(""), 3200);
  }
  useEffect(() => {
    function change() {
      setIntro(null);
      routeTo(route());
      toggle("");
      close();
      apply("全部");
      window.scrollTo(0, 0);
    }
    function hide() {
      toggle("");
    }
    window.addEventListener("hashchange", change);
    window.addEventListener("click", hide);
    return () => {
      window.removeEventListener("hashchange", change);
      window.removeEventListener("click", hide);
    };
  }, []);
  useEffect(() => {
    async function refresh() {
      if (lock.current) return;
      const n = ++version.current;
      try {
        const data = await request("init");
        if (version.current === n) {
          update(data);
          fail("");
        }
      } catch (e) {
        fail(e.message);
      }
    }
    refresh();
    const interval = setInterval(
      () => {
        if (!document.hidden) refresh();
      },
      ["诊聊", "接诊", "医生工作台", "我的问诊"].includes(path) || u?.physician
        ? 2200
        : 30000,
    );
    const focus = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener("visibilitychange", focus);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [path, u?.physician]);
  if (!u)
    return (
      <div className={intro && !failure ? "loading lk-wait" : "loading"}>
        <img src={import.meta.env.BASE_URL + "logo.svg"} width="60" />
        {failure || "正在连接链康医院…"}
        {failure && (
          <button className="btn" onClick={() => location.reload()}>
            重试
          </button>
        )}
      </div>
    );
  const name = u.physician ? docs[u.docId].name : u.members[0].name;
  const member = u.members?.find((m) => m.name === person)?.name || name;
  async function act(op, body = {}, success = "", next = "") {
    if (lock.current) return false;
    lock.current = true;
    version.current++;
    try {
      const data = await request(op, { member, ...body });
      update(data);
      close();
      fail("");
      if (success || op === "consult") sound.cue("success");
      else if (op === "send") sound.cue("tap");
      if (success) notify(success);
      if (op === "consult") go("诊聊/" + data.visits[0].id);
      else if (next) go(next);
      return true;
    } catch (e) {
      notify(e.message);
      return false;
    } finally {
      lock.current = false;
    }
  }
  const renderForm = (op, fields, button, done = "已保存", to = "") => (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        act(
          op,
          {
            ...(op === "consult" ? { doc: modal.data.id } : modal.data),
            ...Object.fromEntries(new FormData(e.target)),
          },
          done,
          to,
        );
      }}
    >
      {fields}
      <button className="btn">{button}</button>
    </form>
  );
  const selectMember = (
    <label>
      就诊人
      <select value={member} onChange={(e) => select(e.target.value)}>
        {u.members?.map((m) => (
          <option key={m.name} value={m.name}>
            {m.name} · {m.relation}
          </option>
        ))}
      </select>
    </label>
  );
  const chooseRecord = (r) => r && popup(r.payload.kind, r);
  const service = (t) =>
    t === "医生工作台" && !u.demo ? popup("账号登录") : go(t);
  const search = (q) =>
    go(
      services.some(([t]) => t === q)
        ? q
        : q
          ? "搜索/" + encodeURIComponent(q)
          : "在线问诊",
    );
  const active = nav.includes(path)
    ? path
    : ["我的预约"].includes(path)
      ? nav[1]
      : ["我的问诊", "诊聊"].includes(path)
        ? nav[2]
        : kinds[path] || path === "联盟链存证"
          ? nav[3]
          : nav[4];
  const due = u.bills?.filter((b) => b.status === "待缴费") || [];
  const next = u.bookings
    .filter((b) => b.status === "待就诊" && b.date >= day())
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  const report = u.records?.find((r) => r.payload.kind === "检查报告");
  const waiting = u.visits.find((v) => ["待接诊", "问诊中"].includes(v.status));
  const updates = [
    waiting && [
      MessageCircleMore,
      "图文问诊 · " + waiting.status,
      docs[waiting.doc].name + " · " + docs[waiting.doc].dept,
      "进入诊聊",
      () => go("诊聊/" + waiting.id),
      "blue",
    ],
    next && [
      CalendarDays,
      "门诊预约",
      docs[next.doc].dept + " · " + docs[next.doc].name + " 医生",
      (next.date === day(1)
        ? "明天"
        : next.date === day()
          ? "今天"
          : next.date.slice(5)) +
        " " +
        next.time,
      () => go("我的预约"),
      "green",
    ],
    report && [
      FileText,
      "检查报告已出",
      report.payload.title,
      "查看报告",
      () => chooseRecord(report),
      "blue",
    ],
    due.length > 0 && [
      Wallet,
      "待缴费用",
      due[0].title,
      "¥" + due.reduce((s, b) => s + b.fee, 0).toFixed(2),
      () => go("在线缴费"),
      "orange",
    ],
  ].filter(Boolean);
  function activity() {
    return updates.length ? (
      updates.map(([Icon, t, sub, n, click, color]) => (
        <button className="activity" key={t} onClick={click}>
          <span className={"round " + color}>
            <Icon size={21} />
          </span>
          <span>
            <b>{t}</b>
            <p>{sub}</p>
          </span>
          <span className={"end " + color}>{n}</span>
          <ChevronRight size={15} />
        </button>
      ))
    ) : (
      <Empty>暂无就诊动态</Empty>
    );
  }
  function grid(list = services) {
    return (
      <div className="serviceGrid">
        {list.map(([t, Icon]) => (
          <button key={t} onClick={() => service(t)}>
            <Icon size={24} />
            {t}
          </button>
        ))}
      </div>
    );
  }
  function home() {
    return (
      <>
        <Hero name={name} search={search} />
        <section className={cx("primary", !showingIntro && "lk-ready")}>
          {primary.map(([t, sub], i) => (
            <button className={"quick q" + i} key={t} onClick={() => go(t)}>
              <div>
                <h2>{t}</h2>
                <span>{sub}</span>
              </div>
              <span className="art" aria-hidden="true">
                <span
                  className="lk-tile"
                  style={{
                    backgroundPosition:
                      (i % 2) * 100 + "% " + (i > 1 ? 100 : 0) + "%",
                  }}
                />
              </span>
            </button>
          ))}
        </section>
        <div className="columns">
          <section className="panel">
            <Head action={
              <div className="row lk-chat-actions">
                <button className="row lk-chat-link" onClick={() => go("我的问诊")}>
                  <MessageCircleMore size={18} />医生聊天
                </button>
                <i />
                <More onClick={() => go("在线问诊")}>全部医生</More>
              </div>
            }>
              推荐医生
            </Head>
            <Doctors popup={popup} home />
          </section>
          <aside>
            <section className="panel">
              <Head
                action={<More onClick={() => go("消息中心")}>全部动态</More>}
              >
                就诊动态
              </Head>
              {activity()}
            </section>
            <button className="chainCard" onClick={() => go("联盟链存证")}>
              <div>
                <b>联盟链存证</b>
                <p>
                  已有 <strong>{u.records.length}</strong> 份医疗凭证上链
                </p>
                <span className="row">
                  查看存证 <ArrowRight size={15} />
                </span>
              </div>
              <ShieldCheck />
            </button>
            <section className="panel">
              <Head action={<More onClick={() => go("便民服务")}>更多</More>}>
                常用服务
              </Head>
              {grid(services.slice(4, 8))}
            </section>
          </aside>
        </div>
      </>
    );
  }
  function visits() {
    return (
      <>
        {desk && (
          <p className="note">
            {u.demo
              ? "演示医生工作台，仅显示当前演示空间中的问诊。"
              : name + "医生 · 仅显示分配给您的问诊。"}
          </p>
        )}
        {!u.visits.length && (
          <Empty>
            暂无问诊记录
            {!desk && (
              <button className="btn" onClick={() => go("在线问诊")}>
                去问诊
              </button>
            )}
          </Empty>
        )}
        {u.visits.map((v) => (
          <button
            key={v.id}
            className="entry full"
            onClick={() => go((desk ? "接诊/" : "诊聊/") + v.id)}
          >
            <Face id={v.doc} />
            <div className="grow">
              <b>
                {docs[v.doc].name} · {docs[v.doc].dept}
              </b>
              <p>
                {v.member}　{stamp(v.messages.at(-1).time)}
              </p>
              <p className="ellipsis">{v.messages.at(-1).text || "[图片]"}</p>
            </div>
            <Label>{v.status}</Label>
            <ChevronRight size={16} />
          </button>
        ))}
        {u.physician && (
          <>
            <h3>门诊预约</h3>
            {u.bookings.map((b) => (
              <div key={b.id} className="entry">
                {b.member}　{b.date} {b.time}　{b.status}
              </div>
            ))}
          </>
        )}
      </>
    );
  }
  function bookings() {
    return (
      <>
        {!u.bookings.length && <Empty>暂无预约记录</Empty>}
        {u.bookings.map((b) => {
          const d = docs[b.doc],
            fee = u.bills.find((f) => f.ref === b.id);
          return (
            <div className="entry wrap" key={b.id}>
              <Face id={d.id} />
              <div className="grow">
                <b>
                  {d.dept} · {d.name}　
                  <Label>
                    {b.status === "待就诊" && !future(b.date, b.time)
                      ? "时段已过"
                      : b.status}
                  </Label>
                </b>
                <p>
                  {b.date}　{b.time}　门诊楼 {d.id + 2} 层
                </p>
                <p>
                  {b.member} · ¥{fee.fee} · {fee.status}{" "}
                  {b.number && "候诊号 " + b.number}
                </p>
              </div>
              <div className="row wrap">
                <button
                  onClick={() =>
                    chooseRecord(u.records.find((r) => r.id === b.proof))
                  }
                >
                  挂号凭证
                </button>
                {b.status === "待就诊" && future(b.date, b.time) && (
                  <button onClick={() => popup("取消预约", { id: b.id })}>
                    取消预约
                  </button>
                )}
                {fee.status === "待缴费" && (
                  <button
                    className="btn"
                    onClick={() => popup("确认缴费", fee)}
                  >
                    去缴费
                  </button>
                )}
                {fee.status === "已缴费" &&
                  b.date === day() &&
                  b.status === "待就诊" && (
                    <button
                      className="btn"
                      onClick={() => act("queue", { id: b.id }, "已签到")}
                    >
                      签到取号
                    </button>
                  )}
              </div>
            </div>
          );
        })}
      </>
    );
  }
  function records() {
    const list = u.records.filter((r) =>
      kinds[path]
        ? kinds[path] === r.payload.kind
        : filter === "全部" || filter === r.payload.kind,
    );
    return (
      <>
        {path === "联盟链存证" && (
          <div className="note stack">
            <b>本地联盟链 · 区块高度 {u.network.height}</b>
            <div className="row wrap">
              {names.map((n, i) => (
                <Label key={n}>
                  {n} {u.network.nodes[i] ? "在线" : "离线"}
                </Label>
              ))}
            </div>
            <small>
              每个区块至少由两个节点签名，链上仅保存加盐摘要和验证信息。点击任意凭证，可重新验证内容和签名。
            </small>
            <button
              className="more"
              onClick={() => downloadJSON("public-keys.json", u.network.keys)}
            >
              <Download size={16} />
              导出节点公钥
            </button>
          </div>
        )}
        {!kinds[path] && (
          <MotionTabs items={["全部", ...Object.values(kinds), "挂号凭证", "退号凭证"]} active={filter} choose={apply} label="档案类型" />
        )}
        {!list.length && <Empty />}
        {list.map((r) => (
          <button
            key={r.id}
            className="entry full"
            onClick={() => chooseRecord(r)}
          >
            <span className="round green">
              <FileText />
            </span>
            <div className="grow">
              <b>{r.payload.title}</b>
              <p>
                {r.payload.kind} · {r.payload.member} · {stamp(r.block.time)}
              </p>
            </div>
            <Label>
              <ShieldCheck size={15} />
              已上链
            </Label>
            <ChevronRight size={16} />
          </button>
        ))}
      </>
    );
  }
  function content() {
    if (desk) return visits();
    switch (path) {
      case "医生工作台":
        return (
          <button className="btn" onClick={() => popup("账号登录")}>
            医生登录
          </button>
        );
      case "消息中心":
        return (
          <>
            {activity()}
            {u.visits.map((v) => (
              <button
                className="entry full"
                key={v.id}
                onClick={() => go("诊聊/" + v.id)}
              >
                {docs[v.doc].name} · {v.status}　{stamp(v.messages.at(-1).time)}
                <ChevronRight />
              </button>
            ))}
            {records()}
          </>
        );
      case "便民服务":
        return grid();
      case "导诊助手":
        return (
          <>
            <div className="note">
              按常见症状查找相关科室，仅供挂号参考。突发胸痛、呼吸困难、意识障碍或其他急症请立即拨打
              120。
            </div>
            {docs.map((d) => (
              <button
                key={d.id}
                className="entry full"
                onClick={() => popup("医生详情", d)}
              >
                <span className="grow">{d.field}</span>
                <Label>{d.dept}</Label>
                <ChevronRight size={16} />
              </button>
            ))}
          </>
        );
      case "搜索":
      case "在线问诊":
      case "预约挂号": {
        let query = "";
        try {
          if (path === "搜索") query = decodeURIComponent(id);
        } catch {}
        return (
          <>
            <SearchBox
              key={page}
              submit={(q) =>
                q ? go("搜索/" + encodeURIComponent(q)) : go("在线问诊")
              }
              value={query}
            />
            {query &&
              grid(
                [
                  ...primary
                    .slice(0, 2)
                    .map(([n], i) => [n, i ? MessageSquareMore : CalendarDays]),
                  ...services,
                ].filter(([n]) => n.includes(query)),
              )}
            <Doctors
              key={page}
              query={query}
              popup={popup}
              mode={path === "预约挂号" ? path : "在线问诊"}
            />
          </>
        );
      }
      case "我的预约":
        return bookings();
      case "在线缴费":
        return (
          <>
            {!u.bills.length && <Empty />}
            {u.bills.map((b) => (
              <div className="entry wrap" key={b.id}>
                <div className="grow">
                  <b>{b.title}</b>
                  <p>
                    {b.member} · {stamp(b.time)} · {b.status}
                  </p>
                </div>
                <b>¥{b.fee}.00</b>
                {b.status === "待缴费" ? (
                  <button className="btn" onClick={() => popup("确认缴费", b)}>
                    模拟缴费
                  </button>
                ) : (
                  b.proof && (
                    <button
                      className="outline"
                      onClick={() =>
                        chooseRecord(u.records.find((r) => r.id === b.proof))
                      }
                    >
                      查看票据
                    </button>
                  )
                )}
              </div>
            ))}
          </>
        );
      case "就诊人管理":
        return u.members.map((m) => (
          <div className="entry" key={m.name}>
            <UserRound />
            {m.name}
            <Label>{m.relation}</Label>
          </div>
        ));
      case "体检预约":
      case "住院服务":
        return packages.map(
          ([n, fee], i) =>
            (path === "住院服务" ? i === 2 : i !== 2) && (
              <div className="entry" key={i}>
                <div className="grow">
                  <b>
                    {n} · ¥{fee}
                  </b>
                  <p>
                    {
                      [
                        "基础化验、血压、内外科检查",
                        "基础套餐、心电图、腹部超声",
                        "输入演示住院号，提交后可在在线缴费中查看",
                      ][i]
                    }
                  </p>
                </div>
                <button className="btn" onClick={() => popup(n, { item: i })}>
                  {i === 2 ? "预交" : "预约"}
                </button>
              </div>
            ),
        );
      case "健康记录":
      case "意见反馈": {
        const list = path === "健康记录" ? u.metrics : u.feedback;
        return list.length ? (
          list.map((item, i) => (
            <div className="entry" key={i}>
              <div>
                <p>
                  {item.member || "反馈已记录 · " + item.id.slice(0, 8)}　
                  {stamp(item.time)}
                </p>
                {item.text}
              </div>
            </div>
          ))
        ) : (
          <Empty />
        );
      }
      case "就医指南":
      case "健康科普":
        return (
          path === "就医指南"
            ? [
                [
                  "门诊就诊流程",
                  "请先选择科室、医生和时间，预约后缴费。就诊当天在「我的预约」签到取号，按预约信息到相应楼层候诊。",
                ],
                [
                  "楼层指引（示例院区）",
                  "1 层　导诊台、药房、收费处\n" +
                    docs.map((d) => d.id + 2 + " 层　" + d.dept).join("\n"),
                ],
                [
                  "退号与退费",
                  "预约时段前可在「我的预约」取消。已缴挂号费会自动模拟退款。",
                ],
                [
                  "急诊须知",
                  "本平台不提供急救服务。突发严重胸痛、意识障碍或呼吸困难时请立即拨打 120。",
                ],
              ]
            : [
                [
                  "家庭血压如何记录",
                  "安静休息至少 5 分钟，坐姿测量，上臂与心脏同高。记录测量时间及结果，复诊时带给医生参考。",
                ],
                [
                  "预防呼吸道感染",
                  "保持室内通风、勤洗手。咳嗽、打喷嚏时用纸巾或手肘遮掩口鼻。",
                ],
                [
                  "就诊前的准备",
                  "整理症状开始时间、变化情况、既往史、过敏史、用药清单和相关检查结果，方便医生了解情况。",
                ],
              ]
        ).map(([t, s]) => (
          <details className="article" key={t}>
            <summary>{t}</summary>
            <p className="pre">{s}</p>
          </details>
        ));
      default:
        return records();
    }
  }
  const action = {
    我的预约: ["预约挂号"],
    预约挂号: ["我的预约"],
    在线问诊: ["我的问诊"],
    健康档案: ["联盟链存证"],
    在线缴费: ["电子票据"],
    就诊人管理: ["添加就诊人", true],
    健康记录: ["记录指标", true],
    意见反馈: ["提交反馈", true],
  }[path];
  const selected = ((path === "接诊" && desk) || (path === "诊聊" && !desk))
    ? u.visits.find(v => v.id === id) : undefined;
  const inbox = !!selected || (!desk && ["我的问诊", "诊聊"].includes(path));
  function body() {
    if (path === "首页" && !desk) return home();
    if (inbox) return <Inbox key={desk ? "doctor" : "patient"}
      {...{ u, selected, desk, act, popup, notify, Face, member }} memberSelect={selectMember} />;
    return (
      <section className="panel detail">
        <Head
          action={
            desk && !u.physician ? (
              <button className="outline" onClick={() => go("首页")}>
                返回患者端
              </button>
            ) : (
              !desk &&
              action && (
                <button
                  className="outline"
                  onClick={() => (action[1] ? popup(action[0]) : go(action[0]))}
                >
                  {path === "在线问诊" && <MessageCircleMore size={16} />}
                  {action[0]}
                </button>
              )
            )
          }
        >
          {desk ? "医生工作台" : path}
        </Head>
        {content()}
      </section>
    );
  }
  function dialog() {
    const { title: t, data: d } = modal;
    if (d?.block) return <Record r={d} u={u} popup={popup} act={act} />;
    const area = (hint, max = 1500) => (
      <textarea name="text" required placeholder={hint} maxLength={max} />
    );
    const choices = (list) => (
      <div className="stack">
        {list.map(([label, fn]) => (
          <button key={label} className="outline" onClick={fn}>
            {label}
          </button>
        ))}
      </div>
    );
    switch (t) {
      case "账号登录":
        return <Auth act={act} />;
      case "预约挂号":
        return <Booking d={d} u={u} memberSelect={selectMember} act={act} />;
      case "医生详情":
        return (
          <div className="stack">
            <div className="row">
              <Face id={d.id} size={76} />
              <b>{d.name}</b>
              {d.dept} · {d.rank}
            </div>
            <p>擅长　{d.field}</p>
            <small>
              演示医生 · 评分 {d.star} · 接诊 {d.count} 人次
            </small>
            {choices(nav.slice(1, 3).map((n) => [n, () => popup(n, d)]))}
          </div>
        );
      case "在线问诊":
        return renderForm(
          "consult",
          <>
            <div className="row">
              <Face id={d.id} />
              <b>{d.name}</b>
              {d.dept} · {d.rank}
            </div>
            {selectMember}
            {area("请描述症状、持续时间及既往情况（请使用虚构资料）")}
            <small>
              免费图文问诊演示，无真实医生接诊。急危重症请立即拨打 120。
            </small>
          </>,
          "发起问诊",
        );
      case "授权资料":
        return (
          <div className="stack">
            <p>
              仅向本次问诊医生展示一份资料，结诊时自动收回。已经阅读的内容无法撤回。
            </p>
            {choices(
              u.records
                .filter(
                  (r) =>
                    r.payload.member === d.member &&
                    ["电子病历", "检查报告"].includes(r.payload.kind),
                )
                .map((r) => [
                  (d.share === r.id ? "✓ " : "") +
                    r.payload.title +
                    " #" +
                    r.block.height,
                  () => act("share", { id: d.id, share: r.id }, "已授权"),
                ]),
            )}
            {d.share && (
              <button
                className="btn"
                onClick={() => act("share", { id: d.id }, "已撤回")}
              >
                撤回授权
              </button>
            )}
            <button onClick={() => go("健康档案")}>管理档案</button>
          </div>
        );
      case "结诊归档":
        return renderForm(
          "finish",
          <>
            {area("填写结诊小结，生成电子病历")}
            <textarea
              name="rx"
              placeholder="可选 · 处方示例，无临床效力"
              maxLength={500}
            />
            <small>确认后对话将只读，病历与消息摘要一同存证。</small>
          </>,
          "确认结诊",
          "病历已归档",
        );
      case "新增报告":
        return renderForm(
          "report",
          <>
            <input
              name="title"
              placeholder="报告名称"
              required
              maxLength="60"
            />
            {area("检验结果（演示）")}
          </>,
          "确认存证",
          "报告已生成",
        );
      case "查看图片":
        return <img src={d} width="100%" alt="诊聊图片" />;
      case "取消预约":
        return renderForm(
          "cancel",
          <p>确定取消本次门诊预约？已缴挂号费将模拟原路退回。</p>,
          "确认取消",
          "已取消预约",
        );
      case "确认缴费":
        return renderForm(
          "pay",
          <>
            <b>
              {d.title}　¥{d.fee}.00
            </b>
            <p>就诊人　{d.member}</p>
            <small>
              仅演示支付流程，不会实际扣款。缴费后生成模拟电子票据。
            </small>
          </>,
          "确认模拟支付",
          "缴费成功",
        );
      case "取药申请":
        return renderForm(
          "order",
          <>
            <p>仅记录模拟申请，不提供实际配药、配送服务。</p>
            <select name="method">
              <option>到院自取</option>
              <option>配送到家</option>
            </select>
            <input name="address" placeholder="配送到家须填写虚构地址" />
          </>,
          "提交申请",
          "已提交申请",
          "电子处方",
        );
      case "添加就诊人":
        return renderForm(
          "member",
          <>
            <input
              required
              name="name"
              maxLength="16"
              placeholder="就诊人姓名（虚构）"
            />
            <select name="relation">
              {["父母", "子女", "配偶", "其他"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </>,
          "保存",
        );
      case "基础体检":
      case "综合体检":
      case "住院预交金":
        return renderForm(
          "package",
          <>
            {selectMember}
            {d.item === 2 ? (
              <input name="number" required placeholder="演示住院号" />
            ) : (
              <label>
                到院日期（上午 8 点 · 体检中心）
                <select name="date">
                  {slots.slice(0, 6).map((_, i) => (
                    <option key={i}>{day(i + 1)}</option>
                  ))}
                </select>
              </label>
            )}
          </>,
          "提交并去缴费",
          "已生成账单",
          "在线缴费",
        );
      case "记录指标":
        return renderForm(
          "metric",
          <>
            {selectMember}
            {area("记录血压、体重或其他健康数据", 200)}
          </>,
          "保存记录",
        );
      case "提交反馈":
        return renderForm(
          "feedback",
          <>
            {area("请输入意见或建议", 500)}
            <small>反馈保存在当前演示空间。</small>
          </>,
          "提交反馈",
        );
    }
  }
  const unread =
    !u.physician &&
    (u.records[0]?.block.time > u.read ||
      u.visits.some(
        (v) => v.messages.at(-1).doctor && v.messages.at(-1).time > u.read,
      ));
  return (
    <>
      <PageTransition
        page={inbox ? (desk ? "接诊" : "医生聊天") : page}
        title={inbox ? (desk ? "接诊" : "医生聊天") : desk ? "医生工作台" : path === "搜索" ? "搜索结果" : path}
      />
      {showingIntro && (
        <Intro replay={intro === "replay"} onDone={() => setIntro(null)}
          silent={!sound.prefs.music && !sound.prefs.effects}
          onMute={(mute) => {
            if (mute || (!sound.prefs.music && !sound.prefs.effects))
              sound.update({music: !mute, effects: !mute});
          }} />
      )}
      {u.publicDemo && (
        <div className="public-demo-bar">
          <a href="/projects/?project=liankang-hospital">← 返回作品集</a>
          <span>虚构问诊演示 · 请勿填写真实信息</span>
        </div>
      )}
      <header>
        <div className="container bar">
          <button className="brand"
            title={path === "首页" && !desk ? "重播开场动画" : "返回首页"}
            onClick={() => path === "首页" && !desk ? setIntro("replay") : go("首页")}>
            <img src={import.meta.env.BASE_URL + "logo.svg"} />
            链康医院
          </button>
          {!u.physician && (
            <MotionTabs variant="navigation" items={nav} active={active} choose={go} label="网站导航" />
          )}
          <div className="row right">
            <SoundMenu sound={sound} open={menu === "sound"} toggle={toggle} />
            {!u.physician && (
              <>
                <button className="secure" onClick={() => go("联盟链存证")}>
                  <ShieldCheck size={17} />
                  联盟链
                  {u.network.nodes.filter(Boolean).length >= 2
                    ? "已连接"
                    : "连接异常"}
                </button>
                <button
                  aria-label="消息中心"
                  className={cx("bell", unread && "unread")}
                  onClick={() => act("read", {}, "", "消息中心")}
                >
                  <Bell size={22} />
                </button>
                <i />
              </>
            )}
            <button
              aria-label={name+"的账户菜单"}
              className="row me"
              onClick={(e) => {
                e.stopPropagation();
                toggle(menu === "user" ? "" : "user");
              }}
            >
              <Face size={36} id={u.docId} />
              <span>{name}</span>
              <ChevronDown size={15} />
            </button>
            {menu === "user" && (
              <div className="dropdown">
                <small>
                  {u.demo
                    ? "患者演示空间"
                    : u.physician
                      ? "医生账号"
                      : "患者账号"}
                </small>
                {!u.physician &&
                  [
                    "就诊人管理",
                    "我的预约",
                    "我的问诊",
                    "联盟链存证",
                    "医生工作台",
                  ].map((t) => (
                    <button key={t} onClick={() => service(t)}>
                      {t}
                    </button>
                  ))}
                {u.publicDemo ? (
                  <button onClick={() => go("我的问诊")}>医生聊天</button>
                ) : u.demo ? (
                  <button onClick={() => popup("账号登录")}>登录 / 注册</button>
                ) : (
                  <button onClick={() => act("logout", {}, "已退出", "首页")}>
                    退出登录
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="container">
        {failure && <p className="error">{failure}</p>}
        {body()}
      </main>
      <footer>
        链康医院 · 联盟链演示系统　仅供体验，请勿输入真实医疗信息。急救请拨打
        120。
        {path === "首页" && !desk && (
          <button className="lk-replay" onClick={() => setIntro("replay")}>
            <CirclePlay size={16} />重播开场动画
          </button>
        )}
      </footer>
      {modal && (
        <Dialog key={modal.title} title={modal.title} close={close}>
          {dialog()}
          {msg && <div className="toast" role="status">{msg}</div>}
        </Dialog>
      )}
      {msg && !modal && <div className="toast" role="status">{msg}</div>}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
