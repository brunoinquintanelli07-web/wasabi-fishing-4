"use client";

import { useEffect, useRef } from "react";
import styles from "./Pond.module.css";
import { startPond } from "./pondSimulation";

/** Water behind the login and the menu: fish follow the pointer and flee clicks. */
export function Pond() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => startPond(canvas.current!), []);
  return <canvas ref={canvas} className={styles.pond} aria-hidden="true" />;
}
