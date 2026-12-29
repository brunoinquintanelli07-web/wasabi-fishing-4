import Image from "next/image";
import styles from "./lists.module.css";

/** Drawing of a species. Its name is always written next to it. */
export function FishIllustration({ src }: { src: string }) {
  return (
    <Image src={src} alt="" width={96} height={56} className={styles.fish} />
  );
}
