// Use the first animated part of each icon. A calendar alone starts six animations.
const groups = {
  date: ".lk-calendar, .q0 .lk-tile",
  chat: ".lk-message, .lucide-headphones, .q1 .lk-tile",
  page: ".lk-file, .lk-book, .lk-pen, .lk-receipt, .q2 .lk-tile",
  coin: ".lk-wallet, .q3 .lk-tile",
  pulse: ".lk-heart, .lk-activity, .lk-scope",
  check: ".lk-check, .lk-download",
  glide: ".lk-search, .lk-compass, .lk-pin, .lk-send",
  bell: ".lk-bell",
  note: ".lk-audio, .lucide-music-2, .lucide-volume-2, .lucide-volume-x",
  join: ".lk-users, .lucide-pill, .lucide-building-complex",
};
export const hoverClips = Object.keys(groups).map((key) => "hover-" + key);

function control(node) {
  return node.closest(".search") || node.closest("button:enabled");
}

export function listenForIconHover(doc, play) {
  let candidate = null;
  let lastPlay = -Infinity;
  function enter(event) {
    if (event.pointerType !== "mouse" || event.buttons) return;
    const host = control(event.target);
    if (host?.contains(event.relatedTarget)) return;
    candidate = null;
    if (
      !host ||
      host.closest(".lk-sound-panel, .lk-intro") ||
      doc.querySelector(".lk-page-paper:not([hidden])")
    )
      return;
    candidate = host;
  }
  function cancel() {
    candidate = null;
  }
  function leave(event) {
    if (candidate && !candidate.contains(event.relatedTarget)) cancel();
  }
  function animate(event) {
    if (
      !candidate ||
      !candidate.matches(":hover") ||
      control(event.target) !== candidate
    )
      return;
    const icon = event.target.closest("svg, .lk-tile");
    if (!icon) return; // Skip the automatic entrance of the four cards.
    const key = Object.keys(groups).find((name) => icon.matches(groups[name]));
    if (!key) return;
    cancel();
    if (event.timeStamp - lastPlay < 220) return;
    if (play("hover-" + key)) lastPlay = event.timeStamp;
  }
  doc.addEventListener("pointerover", enter, true);
  doc.addEventListener("pointerout", leave, true);
  doc.addEventListener("pointerdown", cancel, true);
  doc.addEventListener("animationstart", animate, true);
  doc.addEventListener("visibilitychange", cancel);
  return () => {
    doc.removeEventListener("pointerover", enter, true);
    doc.removeEventListener("pointerout", leave, true);
    doc.removeEventListener("pointerdown", cancel, true);
    doc.removeEventListener("animationstart", animate, true);
    doc.removeEventListener("visibilitychange", cancel);
  };
}
