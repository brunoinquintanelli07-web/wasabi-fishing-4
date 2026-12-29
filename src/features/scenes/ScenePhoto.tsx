import Image from "next/image";
import { ViewTransition } from "react";
import styles from "./ScenePhoto.module.css";

interface ScenePhotoProps {
  sceneId: string;
  src: string;
  /** How wide it is shown, for the browser to pick a file. */
  sizes: string;
}

/**
 * Photo of a place, filling its container. The same place on two pages counts
 * as one photo, so it travels from one to the other.
 */
export function ScenePhoto({ sceneId, src, sizes }: ScenePhotoProps) {
  return (
    <ViewTransition name={`photo-${sceneId}`} share="photo" default="none">
      <Image src={src} alt="" fill preload sizes={sizes} className={styles.photo} />
    </ViewTransition>
  );
}
