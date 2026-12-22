import type { Metadata, Viewport } from "next";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/600.css";
import "./globals.css";
import { AppChrome } from "@/components/layout/AppChrome";

export const metadata: Metadata = {
  // Required for absolute og:/canonical URLs. Keep in sync with sitemap.ts / robots.ts.
  metadataBase: new URL("https://tst.dev"),
  title: {
    default: "tst.dev - Client-side developer utilities",
    template: "%s · tst.dev",
  },
  description:
    "Client-side developer tools for JWT, JSON, diff, regex, hashing, cron, DNS and more.",
  openGraph: {
    title: "tst.dev - Client-side developer utilities",
    description:
      "Client-side developer tools for JWT, JSON, diff, regex, hashing, cron, DNS and more.",
    url: "/",
    siteName: "tst.dev",
    type: "website",
    // Set explicitly so the emitted og:image / twitter:image URLs are the
    // clean static-file paths (auto-detection would append Next's asset
    // fingerprint query string).
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "tst.dev - client-side developer utilities",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "tst.dev - Client-side developer utilities",
    description:
      "Client-side developer tools for JWT, JSON, diff, regex, hashing, cron, DNS and more.",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f5f5" },
    { media: "(prefers-color-scheme: dark)", color: "#1a1b1c" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col">
        <AppChrome>{children}</AppChrome>
      </body>
    </html>
  );
}
