import Image from "next/image";
import styles from "./lists.module.css";

/** Drawing of the species, or a neutral silhouette while it has none. */
export function FishIllustration({ src }: { src: string | null }) {
  if (src) {
    return (
      <Image
        src={src}
        alt=""
        width={96}
        height={56}
        className={styles.fish}
      />
    );
  }
  return (
    <svg viewBox="0 0 96 56" aria-hidden="true" className={styles.fish}>
      <path
        fill="currentColor"
        d="M4 28C16 10 38 6 58 16c6 3 10 6 14 9l18-13c-3 11-3 21 0 32L72 31c-4 3-8 6-14 9C38 50 16 46 4 28Z"
      />
      <circle cx="21" cy="25" r="2.6" fill="var(--rice)" />
    </svg>
  );
}
