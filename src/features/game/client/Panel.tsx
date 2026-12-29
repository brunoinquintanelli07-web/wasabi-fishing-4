import { useEffect, useRef, type ReactNode } from "react";
import buttons from "@/components/button.module.css";
import styles from "./Panel.module.css";

interface PanelProps {
  label: string;
  onClose: () => void;
  /** Full panels cover the screen and let the canvas be seen through. */
  size?: "wide" | "full";
  children: ReactNode;
}

/** Overlay over the running scene. It takes the focus while it is open. */
export function Panel({ label, onClose, size, children }: PanelProps) {
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  return (
    <section ref={panel} tabIndex={-1} role="dialog" aria-label={label} data-size={size} className={styles.panel}>
      <button type="button" className={`${buttons.button} ${styles.close}`} onClick={onClose}>
        Cerrar
      </button>
      {children}
    </section>
  );
}
