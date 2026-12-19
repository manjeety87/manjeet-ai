import type { Metadata, Viewport } from "next";
import { Onest, Unbounded } from "next/font/google";
import "./globals.css";

const display = Unbounded({ variable: "--font-display", subsets: ["latin"], weight: ["500", "700", "800"] });
const body = Onest({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Manjeet, AI version",
  description: "Chat with an AI that texts like Manjeet: Hinglish, short replies, his own style. Built by Manjeet from his own chats.",
};

export const viewport: Viewport = {
  themeColor: "#EEEAFE",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // The keyboard shrinks the page on Android, so the message box stays above it.
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
