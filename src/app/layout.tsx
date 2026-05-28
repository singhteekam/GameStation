import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GameStation — गेम स्टेशन | Play Free Games Online",
  description:
    "Play free online games in India — Bounce Ball, Snake, Wordle Hindi, Tambola, Cricket Quiz and more. No download needed. 100% free.",
  keywords:
    "free games india, tambola online, wordle hindi, bounce ball, cricket quiz, snake game, housie online",
  openGraph: {
    title: "GameStation — गेम स्टेशन",
    description:
      "India's favourite free games. Play Tambola, Bounce Ball, Cricket Quiz and more.",
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "GameStation",
    description: "India's favourite free games, all in one place.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0A0A1A",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
