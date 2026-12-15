import React, { useState, useRef, useLayoutEffect, useEffect } from "react";
import {
  ArrowLeft,
  ArrowDown,
  ImagePlus,
  Info,
  Plus,
  Star,
  X,
  UserRound,
  ListFilter,
  ChevronRight,
} from "lucide-react";
import {
  MessageCircleMore,
  Search,
  Send,
  ShieldCheck,
  FileText,
  Stethoscope,
} from "./AnimatedIcons";
import { MotionTabs } from "./MotionTabs";
import { docs, stamp, day } from "./catalog";
import "./inbox.css";

const last = (v) => v.messages.at(-1);
const timeOf = (time) => stamp(time).slice(11);
const shortDate = (time) =>
  stamp(time).startsWith(day()) ? timeOf(time) : stamp(time).slice(5, 10);
const visitStatus = (v) =>
  ["问诊中", "待接诊"].includes(v.status) ? "进行中" : "已结束";
const go = (path) => {
  location.hash = path;
};

function Transcript({ v, desk, d, Face, popup }) {
  const log = useRef(null);
  const pinned = useRef(true);
  const [unseen, setUnseen] = useState(false);
  function latest() {
    const el = log.current;
    el.scrollTop = el.scrollHeight;
    pinned.current = true;
    setUnseen(false);
  }
  useLayoutEffect(() => {
    if (pinned.current || last(v).doctor === desk || v.summary) latest();
    else setUnseen(true);
  }, [v.messages.length, v.summary]);
  return (
    <div className="talk-stream">
      <div
        className="talk-log"
        role="log"
        aria-label="聊天记录"
        ref={log}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 50;
          if (pinned.current) setUnseen(false);
        }}
      >
        {v.messages.map((m, i) => {
          const mine = m.doctor === desk;
          const date = stamp(m.time).slice(0, 10);
          return (
            <React.Fragment key={i}>
              {(!i || !stamp(v.messages[i - 1].time).startsWith(date)) && (
                <div className="talk-date">
                  {date === day() ? "今天" : date}
                </div>
              )}
              <div className={"talk-msg" + (mine ? " is-mine" : "")}>
                {m.doctor ? (
                  <Face id={d.id} size={32} />
                ) : (
                  <span className="talk-person">{v.member.slice(-1)}</span>
                )}
                <div>
                  <div className="talk-author">
                    {m.doctor ? d.name : v.member}
                    <time>{timeOf(m.time)}</time>
                  </div>
                  {m.image ? (
                    <button
                      className="talk-image"
                      onClick={() => popup("查看图片", m.image)}
                    >
                      <img
                        src={m.image}
                        alt="诊聊图片"
                        onLoad={() => {
                          if (pinned.current) latest();
                        }}
                      />
                    </button>
                  ) : (
                    <div className="talk-bubble">{m.text}</div>
                  )}
                </div>
              </div>
            </React.Fragment>
          );
        })}
        {v.status === "待接诊" && (
          <div className="talk-date">
            {desk ? "接诊后即可回复" : "已提交问诊，等待医生接诊"}
          </div>
        )}
        {v.summary && (
          <div className="talk-summary">
            <b>结诊小结</b>
            <p className="pre">{v.summary}</p>
          </div>
        )}
      </div>
      {unseen && (
        <button className="talk-latest row" onClick={latest}>
          <ArrowDown size={14} />
          查看新消息
        </button>
      )}
    </div>
  );
}

function Composer({
  value,
  change,
  submit,
  attach,
  draft,
  memberSelect,
  notify,
}) {
  const input = useRef(null);
  const file = useRef(null);
  const [busy, setBusy] = useState(false);
  function image(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    if (
      f.size > 440000 ||
      !["image/jpeg", "image/png", "image/webp"].includes(f.type)
    )
      return notify("请选择 430KB 以内的 JPG、PNG 或 WebP 图片");
    const reader = new FileReader();
    reader.onload = () => attach(reader.result);
    reader.onerror = () => notify("图片读取失败");
    reader.readAsDataURL(f);
  }
  async function send(e) {
    e.preventDefault();
    if (busy || !value.trim()) return;
    setBusy(true);
    await submit();
    setBusy(false);
    input.current?.focus({ preventScroll: true });
  }
  return (
    <form onSubmit={send} className="composer talk-compose">
      <textarea
        ref={input}
        value={value}
        maxLength={1500}
        readOnly={busy}
        aria-label={draft ? "问诊描述" : "聊天消息"}
        placeholder={
          draft ? "描述症状、持续时间和想咨询的问题…" : "输入消息，按回车发送"
        }
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            e.keyCode !== 229
          ) {
            e.preventDefault();
            e.currentTarget.form.requestSubmit();
          }
        }}
      />
      <div className="talk-tools">
        {draft ? (
          <div className="talk-member">{memberSelect}</div>
        ) : (
          <>
            <button
              className="talk-square"
              type="button"
              title="发送图片"
              aria-label="发送图片"
              onClick={() => file.current.click()}
            >
              <ImagePlus size={19} />
            </button>
            <input
              ref={file}
              hidden
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={image}
            />
          </>
        )}
        <span className="talk-hint">
          {value.length > 1300
            ? value.length + " / 1500"
            : draft
              ? ""
              : "Shift + Enter 换行"}
        </span>
        <button className="btn" disabled={busy || !value.trim()}>
          <Send size={16} />
          {draft ? "发起问诊" : "发送"}
        </button>
      </div>
    </form>
  );
}

export function Inbox({
  u,
  selected,
  desk,
  act,
  popup,
  notify,
  Face,
  member,
  memberSelect,
}) {
  const visits = [...u.visits].sort((a, b) => last(b).time - last(a).time);
  // Keep the current thread stable when polling changes the inbox sort order.
  const [initial] = useState(() => selected?.id || visits[0]?.id);
  const current =
    selected || visits.find((item) => item.id === initial) || visits[0];
  const [creating, setCreating] = useState(!current && !desk);
  const [doctor, setDoctor] = useState(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("全部");
  const [pane, setPane] = useState("chat");
  const [drafts, setDrafts] = useState({});
  const v = creating ? null : current;
  const d = docs[v ? v.doc : doctor];
  const waiting = v?.status === "待接诊",
    live = v?.status === "问诊中";
  const args = v && { id: v.id, owner: v.owner, asDoctor: desk };
  const shared = !v
    ? null
    : u.physician
      ? v.shared
      : u.records.find((r) => r.id === v.share)?.payload;
  const key = v?.id || "new-" + doctor + "-" + member;
  const text = drafts[key] || "";
  const change = (value) => setDrafts((all) => ({ ...all, [key]: value }));
  useEffect(() => {
    if (selected) {
      setCreating(false);
      setPane("chat");
    }
  }, [selected?.id]);
  const term = query.trim().toLowerCase();
  const match = (fields) =>
    !term || fields.some((field) => field?.toLowerCase().includes(term));
  const rows = creating
    ? docs.filter((doc) => match([doc.dept, doc.name, doc.field]))
    : visits.filter(
        (item) =>
          (filter === "全部" || visitStatus(item) === filter) &&
          match([
            item.member,
            docs[item.doc].name,
            docs[item.doc].dept,
            ...item.messages.map((m) => m.text),
          ]),
      );
  function mode(add) {
    setCreating(add);
    setQuery("");
    setFilter("全部");
    setPane("list");
  }
  function choose(item) {
    if (creating) setDoctor(item.id);
    else go((desk ? "接诊/" : "诊聊/") + item.id);
    setPane("chat");
  }
  async function send() {
    const ok = creating
      ? await act("consult", { doc: d.id, member, text })
      : await act("send", { ...args, text });
    if (ok) {
      change("");
      if (creating) {
        setQuery("");
        setFilter("全部");
      }
    }
  }
  return (
    <section
      className={"talk panel pane-" + pane}
      aria-label={desk ? "医生接诊" : "医生聊天"}
    >
      <div className="talk-list">
        <div className="talk-top">
          <h2>{creating ? "选择医生" : desk ? "接诊会话" : "我的问诊"}</h2>
          {!desk &&
            (creating ? (
              visits.length > 0 && (
                <button className="talk-link" onClick={() => mode(false)}>
                  返回会话
                </button>
              )
            ) : (
              <button
                className="talk-square"
                title="新问诊"
                aria-label="新问诊"
                onClick={() => mode(true)}
              >
                <Plus size={19} />
              </button>
            ))}
          <button
            className="talk-square talk-dismiss-list"
            aria-label="关闭列表"
            onClick={() => setPane("chat")}
          >
            <X size={16} />
          </button>
        </div>
        <label className="talk-search search">
          <Search size={16} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={creating ? "搜索医生" : "搜索会话"}
            placeholder={creating ? "搜索医生或科室" : "搜索会话或消息"}
          />
        </label>
        {!creating && (
          <MotionTabs
            variant="talk-filters"
            label="问诊状态"
            items={["全部", "进行中", "已结束"]}
            active={filter}
            choose={setFilter}
          />
        )}
        <div className="talk-scroller">
          {rows.map((item) => {
            const doc = creating ? item : docs[item.doc];
            const title = !creating && desk ? item.member : doc.name;
            const preview = creating
              ? doc.dept + " · " + doc.rank
              : last(item).text || "[图片]";
            const chosen = creating ? doctor === item.id : item.id === v?.id;
            return (
              <button
                key={item.id}
                className="talk-row"
                onClick={() => choose(item)}
                aria-current={chosen ? "true" : undefined}
              >
                {!creating && desk ? (
                  <span className="talk-person">{title.slice(-1)}</span>
                ) : (
                  <Face id={doc.id} size={39} />
                )}
                <span className="talk-copy">
                  <b className="ellipsis">{title}</b>
                  <span className="ellipsis">{preview}</span>
                </span>
                {creating ? (
                  <ChevronRight size={14} />
                ) : (
                  <span className="talk-meta">
                    {shortDate(last(item).time)}
                    <span>{item.status}</span>
                  </span>
                )}
              </button>
            );
          })}
          {!rows.length && (
            <p className="talk-empty">没有匹配的{creating ? "医生" : "会话"}</p>
          )}
        </div>
        <button
          className="talk-back row"
          onClick={() => go(desk ? "医生工作台" : "在线问诊")}
        >
          <ArrowLeft size={15} />
          {desk ? "返回医生工作台" : "查看全部医生"}
        </button>
      </div>
      <div className="talk-main">
        <div className="talk-head">
          <button
            aria-label={creating ? "选择医生" : "会话列表"}
            className="talk-square talk-open-list"
            onClick={() => setPane("list")}
          >
            <ListFilter size={18} />
          </button>
          {desk ? (
            <span className="talk-person">{v.member.slice(-1)}</span>
          ) : (
            <Face id={d.id} size={42} />
          )}
          <div className="talk-copy">
            <b className="ellipsis">{desk ? v.member : d.name + " 医生"}</b>
            <span className="ellipsis">
              {d.dept} · {desk ? d.name : d.rank}
            </span>
          </div>
          <span
            className={
              "talk-badge" + (live ? " live" : waiting ? " waiting" : "")
            }
          >
            {v?.status || "新问诊"}
          </span>
          <button
            className="talk-square talk-open-info"
            aria-label="问诊详情"
            onClick={() => setPane("info")}
          >
            <Info size={18} />
          </button>
        </div>
        <div key={key} className="talk-thread">
          {v && (
            <div className="talk-actions">
              {u.demo && !desk && (waiting || live) && (
                <a href={"#接诊/" + v.id} target="_blank" rel="noreferrer">
                  打开医生端 ↗
                </a>
              )}
              {!desk && (live || waiting) && (
                <button onClick={() => popup("授权资料", v)}>
                  <ShieldCheck size={15} />
                  授权资料
                </button>
              )}
              {!desk && waiting && (
                <button onClick={() => act("close", args, "已取消")}>
                  取消问诊
                </button>
              )}
              {desk && waiting && (
                <button
                  className="btn"
                  onClick={() => act("accept", args, "已接诊")}
                >
                  接诊
                </button>
              )}
              {desk && live && (
                <>
                  <button onClick={() => popup("新增报告", args)}>
                    新增报告
                  </button>
                  <button
                    className="btn"
                    onClick={() => popup("结诊归档", args)}
                  >
                    结诊归档
                  </button>
                </>
              )}
              {v.proof && !desk && (
                <button
                  onClick={() =>
                    popup(
                      "电子病历",
                      u.records.find((r) => r.id === v.proof),
                    )
                  }
                >
                  <FileText size={15} />
                  查看病历存证
                </button>
              )}
              {shared && (
                <button
                  className="talk-shared-link"
                  onClick={() => setPane("info")}
                >
                  已授权 · {shared.title}
                </button>
              )}
              {!waiting && !live && <span>本次问诊已关闭</span>}
            </div>
          )}
          {v ? (
            <Transcript {...{ v, desk, d, Face, popup }} />
          ) : (
            <div className="talk-welcome">
              <div className="talk-portrait">
                <Face id={d.id} size={78} />
                <span>
                  <MessageCircleMore size={20} />
                </span>
              </div>
              <h2>向{d.name}医生提问</h2>
              <p>
                {d.dept} · {d.rank}
              </p>
              <p>{d.field}</p>
              <button
                className="talk-link talk-open-list"
                onClick={() => setPane("list")}
              >
                更换医生
              </button>
            </div>
          )}
          {(!v || live || (waiting && !desk)) && (
            <Composer
              {...{ member, memberSelect, notify, change }}
              draft={!v}
              value={text}
              submit={send}
              attach={(image) => act("send", { ...args, image })}
            />
          )}
          {!desk && v?.proof && (
            <div className="talk-review row">
              {v.rating ? (
                "已评价 " + v.rating + " 星"
              ) : (
                <>
                  服务评价
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      className="star"
                      key={n}
                      aria-label={n + "星"}
                      onClick={() =>
                        act("review", { ...args, rating: n }, "感谢评价")
                      }
                    >
                      <Star size={18} />
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
          <small className="talk-warning">
            {u.demo ? "双端演示，暂无真实医生接诊。" : "演示系统。"}
            请勿发送真实资料，急症请拨 120。
          </small>
        </div>
      </div>
      <div className="talk-info">
        <div className="talk-top">
          <h3>问诊详情</h3>
          <button
            className="talk-square talk-open-info"
            aria-label="关闭详情"
            onClick={() => setPane("chat")}
          >
            <X size={17} />
          </button>
        </div>
        <section>
          <b>
            <Stethoscope size={17} />
            接诊医生
          </b>
          <div className="row">
            <Face id={d.id} size={40} />
            <div>
              {d.name}
              <p>
                {d.dept} · {d.rank}
              </p>
            </div>
          </div>
          <p>{d.field}</p>
        </section>
        <section>
          <b>
            <UserRound size={16} />
            就诊信息
          </b>
          <dl>
            <dt>就诊人</dt>
            <dd>{v?.member || member}</dd>
            <dt>问诊方式</dt>
            <dd>图文问诊</dd>
            {v && (
              <>
                <dt>发起时间</dt>
                <dd>{stamp(v.messages[0].time).slice(5)}</dd>
              </>
            )}
          </dl>
        </section>
        <section>
          <b>
            <ShieldCheck size={17} />
            资料授权
          </b>
          {shared ? (
            <details open>
              <summary>已授权 · {shared.title}</summary>
              <p className="pre">{shared.body}</p>
            </details>
          ) : (
            <p>
              {v
                ? "当前没有授权资料。"
                : "发起问诊后，可选择一份病历或报告授权给本次接诊医生。"}
            </p>
          )}
        </section>
        {u.demo && (
          <section className="talk-demo">
            <b>演示空间</b>
            <p>
              {desk
                ? "接诊后发送的消息会同步到患者窗口。"
                : "发起问诊后，点击「打开医生端」即可在另一个窗口接诊并回复。"}
            </p>
          </section>
        )}
      </div>
    </section>
  );
}
