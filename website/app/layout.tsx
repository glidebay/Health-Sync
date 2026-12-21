import type { Metadata } from "next";
import "./globals.css";
import SmoothScroll from "../components/SmoothScroll";

export const metadata: Metadata = {
  title: "HealthSync — The Complete Clinic Operating System",
  description:
    "WhatsApp slot booking, live token queues, Doctor PIN consultation, calibrated A4 Rx printing, and FEFO pharmacy ERP.",
  icons: {
    icon: "/images/healthsync-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <SmoothScroll>{children}</SmoothScroll>
      </body>
    </html>
  );
}
