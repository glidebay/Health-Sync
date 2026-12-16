import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cap — Beautiful screen recordings, owned by you",
  description:
    "Lightweight, open source screen recording and instant sharing.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
