import { FishMark } from "@/components/icons";
import styles from "./Loading.module.css";

export function Loading() {
  return (
    <p className={styles.loading} role="status">
      <FishMark />
      Preparando el muelle…
    </p>
  );
}
