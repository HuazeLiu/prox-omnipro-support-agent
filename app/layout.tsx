import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ProxWeld OmniPro 220 Support",
  description: "Local AI support agent for the Vulcan OmniPro 220 welder."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
