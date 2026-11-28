import { PlayerProvider } from "@/components/player/PlayerProvider";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";
import { SiteFooter } from "@/components/SiteFooter";
import { WhatsNew } from "@/components/WhatsNew";
import { SplashScreen, SplashHide } from "@/components/Splash";
import { RegisterSW } from "@/components/RegisterSW";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const display = Bricolage_Grotesque({ variable: "--font-display", subsets: ["latin"], weight: ["700", "800"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const title = "Tap — everything you do, on one profile";
const description = "Link your accounts and share one profile with your friends.";

export const metadata: Metadata = {
  metadataBase: new URL("https://tap-rouge-five.vercel.app"),
  title: { default: title, template: "%s" },
  description,
  applicationName: "Tap",
  appleWebApp: { capable: true, title: "Tap", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.ico",
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: { type: "website", siteName: "Tap", title, description },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f1ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0e12" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans"><SplashScreen /><SplashHide /><PlayerProvider>{children}
        <SiteFooter />
        <RegisterSW />
        <WhatsNew /></PlayerProvider>
      </body>
    </html>
  );
}
