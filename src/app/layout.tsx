import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { THEME_INIT_SCRIPT } from "@/lib/theme-script";
import { CANONICAL_ORIGIN } from "@/lib/site-url";
import { ENFORCED_CSP_META } from "@/lib/security/csp-paths";
import { ZodNoEval } from "@/components/zod-no-eval";
import { PwaRegister } from "@/components/pwa-register";

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_ORIGIN),
  openGraph: {
    type: "website",
    siteName: "AdFlo",
    title: "AdFlo · The Administrative Operations Platform",
    description: "Records, compliance deadlines, and equipment and asset tracking for contractors and property managers, in one place.",
  },
  twitter: { card: "summary_large_image" },
  title: {
    default: "AdFlo · The Administrative Operations Platform",
    template: "%s · AdFlo",
  },
  description:
    "AdFlo is the Administrative Operations Platform for contractors and property managers, ready for other industries. It sits alongside your accounting, payroll and construction management software and handles the paperwork they don't specialize in: records, licenses, insurance, vendors, invoices and projects, with reminders so nothing slips.",
  robots: { index: true, follow: true },
  manifest: "/manifest.webmanifest",
  icons: { apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "AdFlo", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#287cff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} h-full`} suppressHydrationWarning>
      <head>
        {/* Enforced on every page. Pages with a per-request policy cannot also send this as a header (see csp-paths.ts), and framing is blocked by X-Frame-Options. */}
        <meta httpEquiv="Content-Security-Policy" content={ENFORCED_CSP_META} />
        {/* Older iOS versions read this name for "Open as Web App"; Next writes only the newer mobile-web-app-capable tag. */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full"><ZodNoEval /><PwaRegister />{children}</body>
    </html>
  );
}
