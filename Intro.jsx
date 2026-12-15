import React, { useLayoutEffect, useRef, useState } from "react";
import { Volume2, VolumeX, ChevronRight } from "lucide-react";
import { drawHeart, phase, ease } from "./mark";
import "./intro.css";

export function Intro({ replay, onDone, silent, onMute }) {
  const panel = useRef(null),
    sound = useRef(null),
    timeline = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(silent);

  function play() {
    const audio = sound.current;
    audio.currentTime = 0;
    setMuted(false);
    audio.play().catch((err) => {
      if (err.name !== "AbortError" && err.name !== "NotAllowedError")
        setFailed(true);
    });
  }
  function toggle() {
    if (playing) {
      sound.current.pause();
      setMuted(true);
      onMute(true);
    } else {
      timeline.current = performance.now();
      onMute(false);
      play();
    }
  }
  useLayoutEffect(() => {
    const box = panel.current,
      audio = sound.current;
    const el = (selector) => box.querySelector(selector);
    const stage = el(".lk-stage"),
      lockup = el(".lk-lockup"),
      logo = el(".lk-symbol"),
      heart = el("canvas"),
      shade = el(".lk-shade"),
      buttons = el(".lk-actions");
    const letters = box.querySelectorAll(".lk-name span");
    const ctx = heart.getContext("2d");
    if (!ctx) {
      onDone();
      return;
    }
    box.showModal();
    box
      .querySelector(".lk-actions button:last-child")
      .focus({ preventScroll: true });
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const brand = document.querySelector("header .brand");
    let destination, offset, id;
    function measure() {
      const r = brand?.getBoundingClientRect();
      const w = lockup.offsetWidth;
      offset = (w - logo.offsetWidth) / 2;
      destination =
        r && r.top >= 0 && r.bottom <= box.clientHeight
          ? [
              r.x + r.width / 2 - box.clientWidth / 2,
              r.y + r.height / 2 - box.clientHeight / 2,
              r.width / w,
            ]
          : null;
      heart.width = heart.height = Math.ceil(
        heart.clientWidth * Math.min(devicePixelRatio, 2.5),
      );
    }
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    timeline.current = performance.now();
    if (!silent) play();
    // Align with the first decoded audio frame, but never wait on audio
    // when autoplay is denied or the network stalls.
    const sync = () => {
      if (performance.now() - timeline.current < 320) {
        timeline.current = performance.now() - audio.currentTime * 1000;
      }
    };
    audio.addEventListener("playing", sync);
    function frame(now) {
      const elapsed = Math.max(0, (now - timeline.current) / 1000);
      const t = reduce ? 2.53 + phase(elapsed, 2.94, 3.64) * 1.11 : elapsed;
      if (elapsed >= 3.64) {
        onDone();
        return;
      }
      const slide = ease(phase(t, 1.54, 2.23));
      const fly = reduce || !destination ? 0 : ease(phase(t, 2.82, 3.56));
      const fade = ease(phase(t, 2.9, 3.57));
      const [x, y, scale] = destination || [0, 0, 1];
      box.style.backgroundColor = "rgba(249,252,251," + (1 - fade) + ")";
      stage.style.opacity = 1 - fade;
      buttons.style.opacity = 1 - ease(phase(t, 2.8, 3.18));
      lockup.style.transform =
        "translate(" +
        ((1 - slide) * offset + x * fly) +
        "px," +
        y * fly +
        "px) scale(" +
        (1 - (1 - scale) * fly) +
        ")";
      lockup.style.opacity =
        1 - ease(phase(t, destination && !reduce ? 3.43 : 3.03, 3.6));
      const form = ease(phase(t, 1.09, 1.44));
      const bounce = 1 + 0.095 * Math.sin(phase(t, 1.28, 1.6) * Math.PI);
      logo.style.transform =
        "rotate(" +
        -56 * (1 - form) +
        "deg) scale(" +
        form * bounce * (1.69 - 0.69 * slide) +
        ")";
      logo.style.opacity = ease(phase(t, 1.09, 1.23));
      const lift = 1 - Math.pow(2 * phase(t, 0.41, 1.08) - 1, 2);
      shade.style.opacity =
        (0.12 + 0.16 * (1 - lift)) *
        ease(phase(t, 0, 0.36)) *
        (1 - ease(phase(t, 1.16, 1.75)));
      shade.style.transform = "scale(" + (1.05 - lift * 0.51) + ")";
      letters.forEach((letter, i) => {
        const appear =
          1 - Math.pow(1 - phase(t, 1.73 + i * 0.078, 2.24 + i * 0.078), 4);
        letter.style.transform = "translateY(" + (1 - appear) * 106 + "%)";
        letter.style.opacity = appear;
      });
      if (brand && destination && !reduce)
        brand.style.opacity = ease(phase(t, 3.43, 3.59));
      buttons.style.pointerEvents = t > 3.15 ? "none" : "auto";
      drawHeart(ctx, t);
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    const hide = () => {
      if (document.hidden) onDone();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      cancelAnimationFrame(id);
      ro.disconnect();
      document.removeEventListener("visibilitychange", hide);
      audio.removeEventListener("playing", sync);
      audio.pause();
      if (brand) brand.style.removeProperty("opacity");
      box.close();
    };
  }, []);
  return (
    <dialog
      className="lk-intro"
      aria-label="链康医院开场动画"
      ref={panel}
      onCancel={(e) => {
        e.preventDefault();
        onDone();
      }}
    >
      <audio
        ref={sound}
        src={import.meta.env.BASE_URL + "liankang-intro.mp3"}
        preload="auto"
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
      />
      <div className="lk-stage" aria-hidden="true">
        <div className="lk-shade" />
      </div>
      <div className="lk-lockup" aria-hidden="true">
        <div className="lk-emblem">
          <img className="lk-symbol" src={import.meta.env.BASE_URL + "logo.svg"} alt="" />
          <canvas />
        </div>
        <div className="lk-name">
          {"链康医院".split("").map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
      </div>
      <div className="lk-actions">
        {!failed && (
          <button onClick={toggle} aria-pressed={playing}>
            {playing ? <Volume2 size={17} /> : <VolumeX size={17} />}
            {playing ? "静音" : muted ? "开启声音" : "有声播放"}
          </button>
        )}
        <button onClick={onDone}>
          {replay ? "结束播放" : "跳过"}
          <ChevronRight size={16} />
        </button>
      </div>
    </dialog>
  );
}
