import React, { useLayoutEffect, useRef } from "react";

// Adapt the sliding highlight of 21st Animated Tabs to both links and filters.
export function MotionTabs({
  items,
  active,
  choose,
  variant = "filters",
  label,
}) {
  const group = useRef(null);
  const Tag = variant === "navigation" ? "nav" : "div";
  useLayoutEffect(() => {
    const host = group.current;
    const item = host.querySelector("[data-current]");
    if (!item) return;
    const measure = () => {
      host.style.setProperty("--tab-left", item.offsetLeft + "px");
      host.style.setProperty("--tab-width", item.offsetWidth + "px");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    for (const child of host.children) observer.observe(child);
    return () => observer.disconnect();
  }, [active, variant, items.join("|")]);
  return (
    <Tag
      ref={group}
      className={"lk-tabs " + variant}
      aria-label={label}
      role={Tag === "nav" ? undefined : "group"}
    >
      {items.map((t) => (
        <button
          type="button"
          key={t}
          className={
            active === t ? (Tag === "nav" ? "active" : "selected") : ""
          }
          data-current={active === t || undefined}
          aria-current={Tag === "nav" && active === t ? "page" : undefined}
          aria-pressed={Tag === "nav" ? undefined : active === t}
          onClick={() => choose(t)}
        >
          {t}
        </button>
      ))}
    </Tag>
  );
}
