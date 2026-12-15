import React, { useLayoutEffect, useState, useRef, useEffect } from "react";
import {
  Volume2,
  VolumeX,
  Music2,
  MousePointerClick,
  MousePointer2,
  X,
  Play,
} from "lucide-react";
import { AudioLines } from "./AnimatedIcons";
import { hoverClips, listenForIconHover } from "./hoverSounds";
import "./sound.css";

const storageKey = "liankang.sound.v1";
const defaults = { music: true, effects: true, hover: true, volume: 65 };
function load() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (
      typeof data?.music === "boolean" &&
      typeof data.effects === "boolean" &&
      Number.isInteger(data.volume) &&
      data.volume >= 1 &&
      data.volume <= 100
    )
      return { ...data, hover: data.hover !== false };
  } catch {}
  return defaults;
}

const cueNames = ["navigate", "open", "close", "tap", "success", ...hoverClips];
// Keep media elements alive across hash navigation. Only user actions play cues.
export function useSound(active) {
  const [prefs, setPrefs] = useState(load);
  const [status, setStatus] = useState("idle");
  const bg = useRef(null),
    clips = useRef({}),
    last = useRef(null);
  const enabled = useRef(false),
    settings = useRef(prefs);
  function update(change) {
    const next = { ...settings.current, ...change };
    settings.current = next;
    setPrefs(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  }
  function cue(name) {
    if (!enabled.current || document.hidden || !settings.current.effects)
      return;
    const audio = clips.current[name];
    if (!audio) return;
    // A hover must never cut off a click, confirmation, or earlier note.
    if (
      name.startsWith("hover-") &&
      (!settings.current.hover ||
        (last.current && !last.current.paused && !last.current.ended))
    )
      return;
    last.current?.pause();
    last.current = audio;
    audio.currentTime = 0;
    audio.play().catch(() => {});
    return true;
  }
  function start() {
    const audio = bg.current;
    if (
      !enabled.current ||
      document.hidden ||
      !settings.current.music ||
      !audio?.paused
    )
      return;
    audio.play().catch((err) => {
      if (
        err.name !== "AbortError" &&
        enabled.current &&
        settings.current.music &&
        audio.paused
      )
        setStatus(err.name === "NotAllowedError" ? "waiting" : "failed");
    });
  }
  useLayoutEffect(() => {
    enabled.current = active;
    settings.current = prefs;
    const audio = bg.current;
    if (!audio) return;
    audio.volume = prefs.volume / 100;
    if (
      !prefs.effects ||
      !active ||
      (!prefs.hover && last.current?.dataset.hover)
    )
      last.current?.pause();
    if (!active || !prefs.music || document.hidden) audio.pause();
    else start();
  }, [active, prefs]);
  useEffect(() => {
    function visibility() {
      if (document.hidden) {
        bg.current?.pause();
        last.current?.pause();
      } else start();
    }
    function handleClick(event) {
      if (!enabled.current) return;
      const button = event.target.closest("button");
      if (button?.closest(".lk-sound-panel")) return;
      start();
      if (
        !button ||
        button.disabled ||
        button.closest(".lk-intro, .lk-replay, .brand, .lk-sound-button")
      )
        return;
      if (button.matches("[aria-label='关闭']")) cue("close");
      else if (
        button.closest("nav, .serviceGrid") ||
        button.matches(".more,.quick,.secure,.chainCard,.bell")
      )
        cue("navigate");
      else if (!button.matches("form .btn")) cue("tap");
    }
    function sync(event) {
      if (event.key === storageKey) setPrefs(load());
    }
    const stopHover = listenForIconHover(document, cue);
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("click", handleClick, true);
    document.addEventListener("keydown", start, true);
    window.addEventListener("storage", sync);
    return () => {
      stopHover();
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("keydown", start, true);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return {
    prefs,
    status,
    update,
    cue,
    start,
    media: (
      <>
        <audio
          ref={bg}
          loop
          src={import.meta.env.BASE_URL + "sound/garden.mp3"}
          preload={prefs.music ? "auto" : "none"}
          onPlaying={() => setStatus("playing")}
          onPause={() => setStatus("idle")}
          onError={() => setStatus("failed")}
        />
        {cueNames.map((name) => (
          <audio
            key={name}
            data-hover={name.startsWith("hover-") || undefined}
            ref={(el) => {
              clips.current[name] = el;
            }}
            src={import.meta.env.BASE_URL + "sound/" + name + ".mp3"}
            preload="auto"
          />
        ))}
      </>
    ),
  };
}

export function SoundMenu({ sound, open, toggle }) {
  const trigger = useRef(null);
  const { prefs, status, update, cue, start } = sound;
  const { music, effects, hover, volume } = prefs;
  const pending = music && status !== "playing";
  function close() {
    toggle("");
    trigger.current?.focus();
  }
  useEffect(() => {
    if (!open) return;
    const key = (e) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [open]);
  return (
    <>
      {sound.media}
      <button
        ref={trigger}
        className={
          "lk-sound-button" + (status === "playing" ? " sounding" : "")
        }
        aria-label="声音设置"
        aria-expanded={open}
        title={pending ? "点击播放背景音乐" : "声音设置"}
        onClick={(e) => {
          e.stopPropagation();
          toggle(open ? "" : "sound");
        }}
      >
        {status === "playing" ? (
          <AudioLines size={21} />
        ) : pending ? (
          <Music2 size={20} />
        ) : effects ? (
          <Volume2 size={20} />
        ) : (
          <VolumeX size={20} />
        )}
      </button>
      {open && (
        <section
          aria-label="声音设置"
          className="lk-sound-panel"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="between">
            <b>声音设置</b>
            <button
              aria-label="关闭声音设置"
              className="lk-sound-close"
              onClick={close}
            >
              <X size={18} />
            </button>
          </div>
          <button
            role="switch"
            aria-label="背景音乐"
            aria-checked={music}
            className="lk-sound-line"
            onClick={() => {
              update({ music: !music });
              if (!music) start();
            }}
          >
            <Music2 size={17} />
            背景音乐
            <span className="lk-switch" />
          </button>
          {music && (
            <>
              <div className="lk-sound-volume">
                <input
                  aria-label="音乐音量"
                  type="range"
                  min="1"
                  max="100"
                  value={volume}
                  onChange={(e) => {
                    update({ volume: Number(e.target.value) });
                    start();
                  }}
                />
                <output>{volume}%</output>
              </div>
              <div className="lk-track">
                {pending ? (
                  <button onClick={start}>
                    <Play size={14} />
                    {status === "failed" ? "重新播放" : "播放音乐"}
                  </button>
                ) : (
                  <span>正在播放</span>
                )}
                <span>晴日花园</span>
              </div>
            </>
          )}
          <button
            role="switch"
            aria-label="操作音效"
            aria-checked={effects}
            className="lk-sound-line"
            onClick={() => {
              update({ effects: !effects });
              if (!effects) cue("tap");
            }}
          >
            <MousePointerClick size={17} />
            操作音效
            <span className="lk-switch" />
          </button>
          <button
            role="switch"
            aria-label="悬停音效"
            aria-checked={effects && hover}
            disabled={!effects}
            className="lk-sound-line"
            onClick={() => {
              update({ hover: !hover });
              if (!hover) cue("hover-chat");
            }}
          >
            <MousePointer2 size={17} />
            悬停音效
            <span className="lk-switch" />
          </button>
          <div className="lk-sound-foot">
            <button disabled={!effects} onClick={() => cue("success")}>
              <Play size={13} />
              试听提示音
            </button>
            <button
              onClick={() => {
                const on = !music && !effects;
                update({ music: on, effects: on });
                if (on) start();
              }}
            >
              {music || effects ? "全部静音" : "全部开启"}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
