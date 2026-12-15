import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hoverClips, listenForIconHover } from "../hoverSounds.js";

test("all hover cues ship locally as MP3 files", () => {
  assert.equal(new Set(hoverClips).size, 10);
  for (const name of hoverClips) {
    const bytes = readFileSync(
      new URL("../public/sound/" + name + ".mp3", import.meta.url),
    );
    assert.equal(bytes.subarray(0, 3).toString(), "ID3");
  }
});

test("one cue per mouse entry, no delayed notes, clicks, touches or covered controls", () => {
  const events = new Map();
  const notes = [];
  let covered = false;
  const doc = {
    addEventListener: (name, fn) => events.set(name, fn),
    removeEventListener: (name) => events.delete(name),
    querySelector: () => covered,
  };
  const host = {
    closest: (selector) => (selector === "button:enabled" ? host : null),
    contains: (node) => node === host,
    matches: () => true,
  };
  const svg = { matches: (selector) => selector.includes(".lk-calendar") };
  const path = {
    closest: (selector) =>
      selector.includes("svg") ? svg : host.closest(selector),
  };
  const enter = (pointerType = "mouse", relatedTarget = null) =>
    events.get("pointerover")({ target: host, pointerType, relatedTarget });
  const animate = (timeStamp) =>
    events.get("animationstart")({ target: path, timeStamp });
  const stop = listenForIconHover(doc, (name) => notes.push(name));
  enter();
  animate(0);
  enter("mouse", host);
  animate(350);
  assert.deepEqual(notes, ["hover-date"]);
  enter();
  animate(400);
  enter();
  animate(500);
  animate(740);
  assert.equal(notes.length, 2);
  enter("touch");
  animate(800);
  enter();
  events.get("pointerdown")();
  animate(1100);
  enter();
  events.get("pointerout")({ relatedTarget: null });
  animate(1400);
  covered = true;
  enter();
  animate(1700);
  assert.equal(notes.length, 2);
  stop();
  assert.equal(events.size, 0);
});
