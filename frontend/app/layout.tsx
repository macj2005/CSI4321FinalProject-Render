import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Campus Chess Frontend",
  description: "Frontend-only chess app with play, broadcast, and spectator flows",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/mode", label: "Play Modes" },
    { href: "/friends", label: "Friends" },
    { href: "/test", label: "Test Mode" },
    { href: "/play?mode=peer", label: "Peer Game" },
    { href: "/play?mode=broadcast", label: "Broadcast Game" },
    { href: "/broadcast", label: "Watch Games" },
    { href: "/signup", label: "Sign Up" },
    { href: "/login", label: "Login" },
  ];

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="app-header">
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-6 py-4">
            <Link href="/" className="mr-2 text-lg font-semibold text-[#2d2a24]">
              Campus Chess
            </Link>
            <nav className="flex flex-wrap items-center gap-2 text-sm font-medium">
              {navLinks.map((link) => (
                <Link key={link.href} href={link.href} className="nav-link">
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</main>
      </body>
    </html>
  );
}
