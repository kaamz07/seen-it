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

const STEPS = [
  { title: "Show it or describe it", body: "Take a photo, upload a screenshot, or type what you remember." },
  { title: "See the videos", body: "The one you most likely saw is pinned, with every other match below." },
  { title: "Get an honest verdict", body: "A score backed by real quotes. Hide paid videos to see what changes." },
];

const TOOLS = [
  { name: "Oriane", role: "Video search", href: "https://oriane.xyz", logo: "/logos/oriane.png" },
  { name: "Context.dev", role: "Product page and price", href: "https://www.context.dev", logo: "/logos/context.png" },
  { name: "Claude", role: "Understanding and verdict", href: "https://www.anthropic.com", logo: "/logos/anthropic.png" },
  { name: "Mobbin", role: "Design references", href: "https://mobbin.com", logo: "/logos/mobbin.png" },
  { name: "Vercel", role: "Hosting", href: "https://vercel.com", logo: "/logos/vercel.png" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${serif.variable} ${display.variable} h-full antialiased`}>
      <body className="h-full sm:bg-surface-2">
        <div className="mx-auto flex h-dvh w-full items-center justify-center lg:max-w-[1040px] lg:justify-between lg:gap-16 lg:px-10">
          {/* Desktop only: the pitch sits to the left of the phone column. */}
          <aside className="hidden max-h-full max-w-[440px] overflow-y-auto py-6 lg:block">
            <p className="text-label text-ink-2">Seen It</p>
            <h1 className="mt-3 text-display text-ink">Saw it in a video? Find out if it&apos;s worth it.</h1>
            <p className="mt-4 text-body text-ink-2">
              Seen It finds the real TikTok, Instagram and YouTube videos about a product, then tells you what
              creators and commenters actually think, with paid posts separated from everyone else.
            </p>

            <ol className="mt-8 flex flex-col gap-4">
              {STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-3">
                  <span className="tabular flex size-7 shrink-0 items-center justify-center rounded-full bg-surface text-caption text-ink ring-1 ring-line">
                    {i + 1}
                  </span>
                  <span>
                    <span className="block text-label text-ink">{step.title}</span>
                    <span className="block text-label font-normal text-ink-2">{step.body}</span>
                  </span>
                </li>
              ))}
            </ol>

            <p className="mt-10 text-caption text-ink-3">Powered by</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              {TOOLS.map((tool) => (
                <li key={tool.name}>
                  <a href={tool.href} target="_blank" rel="noreferrer" className="flex items-center gap-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- tiny static logos */}
                    <img src={tool.logo} alt="" width={28} height={28} className="size-7 rounded-[8px] ring-1 ring-line" />
                    <span>
                      <span className="block text-label text-ink">{tool.name}</span>
                      <span className="block text-caption font-normal text-ink-2">{tool.role}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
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
