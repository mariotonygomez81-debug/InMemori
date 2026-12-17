import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", display: "swap" });

export const metadata: Metadata = {
  title: "InMemori | Homenajes Digitales",
  description: "Homenajes digitales. Memorias que trascienden. Sus historias viven para siempre.",
  applicationName: "InMemori",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "InMemori", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icons/inmemori-192.svg", type: "image/svg+xml" }], apple: [{ url: "/icons/inmemori-192.svg", type: "image/svg+xml" }] }
};

export const viewport: Viewport = {
  themeColor: "#FAF9F6",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-AR">
      <body className={`${inter.variable} ${playfair.variable}`}>{children}</body>
    </html>
  );
}
