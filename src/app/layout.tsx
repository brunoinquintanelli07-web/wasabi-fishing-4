import type { Metadata } from "next";
import { Dela_Gothic_One, Zen_Kaku_Gothic_New } from "next/font/google";
import { ClickPoint } from "@/components/ClickPoint";
import { GAME_TAGLINE, GAME_TITLE } from "@/config";
import "./globals.css";

// Japanese fonts ship in ~120 slices and Next.js would preload them all. Without
// preload, the browser fetches only the Latin slice it needs.
const display = Dela_Gothic_One({
  weight: "400",
  preload: false,
  variable: "--font-display",
});

const body = Zen_Kaku_Gothic_New({
  weight: ["500", "700"],
  preload: false,
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: GAME_TITLE,
  description: GAME_TAGLINE,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${display.variable} ${body.variable}`}>
      <body>
        <ClickPoint />
        {children}
      </body>
    </html>
  );
}
