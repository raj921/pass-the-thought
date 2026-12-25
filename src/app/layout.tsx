import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Bricolage_Grotesque } from "next/font/google";
import Link from "next/link";
import { Providers } from "@/components/providers";
import { themeScript, ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

const atkinson = Atkinson_Hyperlegible({ weight: ["400", "700"], subsets: ["latin"], variable: "--font-atkinson" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });

const description =
  "Split a real language model between the phones in a room. Everyone holds a piece, and together you tell a story.";
export const metadata: Metadata = {
  title: { default: "Pass the Thought", template: "%s | Pass the Thought" },
  description,
  openGraph: { title: "Pass the Thought", description, type: "website" },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f1f5f0" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1712" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${atkinson.variable} ${bricolage.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh font-sans text-base antialiased">
        <header className="mx-auto flex max-w-[1152px] items-center justify-between px-2 py-2 sm:px-4">
          <Link href="/" className="rounded-md font-display text-lg font-bold">
            Pass the Thought
          </Link>
          <ThemeToggle />
        </header>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
