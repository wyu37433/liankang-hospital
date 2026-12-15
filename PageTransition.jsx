import React, { useLayoutEffect, useRef } from "react";
import { sizePaper, drawPaper, transitionMs } from "./lewitt";

export function PageTransition({ page, title }) {
  const canvas = useRef(null);
  const previous = useRef(page);
  useLayoutEffect(() => {
    const changed = previous.current !== page;
    previous.current = page;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    if (!changed || reduce.matches || document.hidden) return;
    const sheet = canvas.current;
    let width, height, drawing, request, expiry;
    function measure() {
      width = sheet.clientWidth;
      height = sheet.clientHeight;
      drawing = sizePaper(sheet, width, height, devicePixelRatio);
    }
    function finish() {
      cancelAnimationFrame(request);
      clearTimeout(expiry);
      sheet.removeAttribute("data-cover");
      sheet.hidden = true;
      sheet.width = sheet.height = 0;
      window.removeEventListener("resize", measure);
      window.removeEventListener("keydown", finish);
      document.removeEventListener("visibilitychange", finish);
      reduce.removeEventListener("change", finish);
      sheet.removeEventListener("click", finish);
    }
    const start = performance.now();
    function frame(now) {
      const t = Math.max(0, now - start);
      if (t >= transitionMs || !drawing) return finish();
      // Start the incoming elements as the print lifts, including on early skip.
      if (t >= transitionMs - 180 && sheet.hasAttribute("data-cover"))
        sheet.removeAttribute("data-cover");
      drawPaper(drawing, width, height, title, t);
      sheet.style.opacity = Math.min(1, (transitionMs - t) / 198);
      request = requestAnimationFrame(frame);
    }
    sheet.setAttribute("data-cover", "");
    sheet.hidden = false;
    measure();
    sheet.addEventListener("click", finish);
    window.addEventListener("keydown", finish);
    window.addEventListener("resize", measure);
    document.addEventListener("visibilitychange", finish);
    reduce.addEventListener("change", finish);
    expiry = setTimeout(finish, transitionMs + 80);
    frame(start);
    return finish;
  }, [page, title]);
  return (
    <canvas aria-hidden="true" ref={canvas} className="lk-page-paper" hidden />
  );
}
