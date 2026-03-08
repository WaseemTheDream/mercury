import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mercury — Skyline Rush",
  description: "Pilot through procedurally generated cityscapes at blistering speed.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-black text-white overflow-hidden">
        {children}
      </body>
    </html>
  );
}
