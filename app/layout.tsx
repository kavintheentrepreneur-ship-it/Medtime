import type { Metadata, Viewport } from "next";
import Navbar from "@/components/Navbar";
import { Space_Grotesk } from "next/font/google";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#12161D",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: {
    default: "MedTime",
    template: "%s | MedTime",
  },
  description: "Departure board for clinic queues.",
  applicationName: "MedTime",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "MedTime",
  },
  openGraph: {
    title: "MedTime",
    description: "Departure board for clinic queues.",
    siteName: "MedTime",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={spaceGrotesk.variable}>
      <body
        className="font-sans antialiased min-h-screen bg-[var(--paper)] text-[var(--ink)] flex flex-col"
        suppressHydrationWarning
      >
        <Navbar />
        <main className="flex-1 max-w-md w-full mx-auto px-4 py-6">
          {children}
        </main>
      </body>
    </html>
  );
}
