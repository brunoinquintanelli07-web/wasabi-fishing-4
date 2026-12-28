import type { Metadata } from "next";
import { GAME_TAGLINE, GAME_TITLE } from "@/config";
import "./globals.css";

export const metadata: Metadata = {
  title: GAME_TITLE,
  description: GAME_TAGLINE,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
