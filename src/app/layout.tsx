import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Used by the first-screen variants only.
const serif = Instrument_Serif({ variable: "--font-serif", subsets: ["latin"], weight: "400", style: ["normal", "italic"] });
const display = Bricolage_Grotesque({ variable: "--font-display", subsets: ["latin"], weight: ["800"] });

export const metadata: Metadata = {
  title: "Seen It",
  description: "Show it or describe it. See the videos, and whether it's worth it.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f4f0" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0b" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${serif.variable} ${display.variable} h-full antialiased`}>
      <body className="h-full sm:bg-surface-2">
        <div className="mx-auto flex h-dvh w-full items-center justify-center lg:max-w-[980px] lg:justify-between lg:gap-16 lg:px-10">
          {/* Desktop only: the pitch sits to the left of the phone column. */}
          <aside className="hidden max-w-[400px] lg:block">
            <p className="text-label text-ink-2">Seen It</p>
            <p className="mt-4 text-display text-ink">Show it or describe it.</p>
            <p className="mt-4 text-heading font-normal text-ink-2">
              See the videos, and whether it&apos;s worth it.
            </p>
          </aside>
          {/* Phone column: full-bleed on mobile, a 430px device frame on desktop. Screens scroll inside it. */}
          <div className="relative flex h-dvh w-full max-w-[430px] shrink-0 flex-col overflow-hidden bg-bg sm:h-[min(calc(100dvh-3rem),900px)] sm:rounded-[40px] sm:shadow-e1 sm:ring-1 sm:ring-line">
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
