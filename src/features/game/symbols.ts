import type { SlotSymbol } from "./casino.ts";

/**
 * Drawings of the slot machine, in a box of 100 x 100. The reels paint them on
 * a canvas and the panel as SVG, from the same paths.
 */
export interface Stroke {
  d: string;
  fill: string;
}

const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

export const SYMBOL_ART: Record<SlotSymbol, Stroke[]> = {
  wasabi: [
    { d: "M56 30C58 14 74 8 90 10C87 24 74 34 56 30Z", fill: "#3f7d46" },
    { d: "M14 80C6 62 24 54 30 46C28 34 44 22 54 32C62 22 80 30 74 46C90 50 96 70 86 80C68 92 32 92 14 80Z", fill: "#8dbf3f" },
    { d: "M28 66C32 52 44 48 56 40C50 54 38 58 36 72Z", fill: "#d3ea8a" },
  ],
  dorado: [
    { d: "M38 36L54 16L66 36Z", fill: "#d9861f" },
    { d: "M8 52C22 26 60 24 76 46L94 28L89 52L94 76L76 58C60 82 22 78 8 52Z", fill: "#f2b233" },
    { d: "M14 57C28 70 56 72 72 58C58 66 32 66 14 57Z", fill: "#ffdd74" },
    { d: circle(28, 47, 6), fill: "#2a1c12" },
  ],
  mojarra: [
    { d: "M10 50C22 22 58 20 74 42L92 30L88 50L92 70L74 58C58 80 22 78 10 50Z", fill: "#a9c0c8" },
    { d: "M22 44C36 34 56 34 70 44C56 42 38 44 22 52Z", fill: "#67858f" },
    { d: "M76 46L88 40L86 50L88 60L76 54Z", fill: "#e2603f" },
    { d: circle(27, 46, 5.5), fill: "#14232a" },
  ],
  boya: [
    { d: "M46 6h8v24h-8Z", fill: "#e2a33a" },
    { d: "M24 52a26 26 0 0 1 52 0Z", fill: "#e2402f" },
    { d: "M24 52a26 30 0 0 0 52 0Z", fill: "#f5f0e2" },
    { d: "M46 80h8v15h-8Z", fill: "#2a2f2c" },
    { d: "M32 46C34 36 40 32 46 31C42 36 39 41 39 46Z", fill: "#ff9c8a" },
  ],
  anzuelo: [
    { d: circle(60, 17, 11) + circle(60, 17, 4.5), fill: "#d5dde0" },
    { d: "M54 25H66V62C66 78 54 89 40 89C26 89 14 78 14 63V44L34 66L24 64C25 72 32 77 40 77C48 77 54 71 54 62Z", fill: "#d5dde0" },
    { d: "M58 30H62V62C62 68 60 73 57 76C59 71 58 66 58 62Z", fill: "#8f9ea4" },
  ],
  pan: [
    { d: "M12 50C10 24 90 24 88 50C88 58 82 61 80 61V84H20V61C18 61 12 58 12 50Z", fill: "#b9772f" },
    { d: "M26 56C24 40 76 40 74 56V76H26Z", fill: "#f3d79c" },
    { d: circle(40, 58, 3) + circle(58, 64, 4) + circle(48, 70, 2.5), fill: "#d8b270" },
  ],
};
