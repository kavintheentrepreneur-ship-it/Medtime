import type { Metadata, Viewport } from "next";
import Navbar from "@/components/Navbar";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#059669",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: {
    default: "Medtime (ClinicQ) — Smart Clinic Queue & Leave-By Tracker",
    template: "%s | Medtime",
  },
  description:
    "Real-time clinic queue tracking and predictive leave-by times so you never wait in crowded waiting rooms.",
  applicationName: "Medtime",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Medtime",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className="antialiased min-h-screen bg-slate-50 text-slate-900 flex flex-col selection:bg-emerald-100 selection:text-emerald-900"
        suppressHydrationWarning
      >
        <Navbar />
        <main className="flex-1 max-w-md w-full mx-auto p-4">
          {children}
        </main>
      </body>
    </html>
  );
}
