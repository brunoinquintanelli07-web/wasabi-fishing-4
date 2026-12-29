"use client";

import { useEffect } from "react";

/** Remembers where the last click was, so the next page can flood in from there. */
export function ClickPoint() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      let { clientX: x, clientY: y } = event;
      // Clicks made with the keyboard have no position.
      if (event.detail === 0 && event.target instanceof Element) {
        const box = event.target.getBoundingClientRect();
        x = box.left + box.width / 2;
        y = box.top + box.height / 2;
      }
      const { style } = document.documentElement;
      style.setProperty("--splash-x", `${x}px`);
      style.setProperty("--splash-y", `${y}px`);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
