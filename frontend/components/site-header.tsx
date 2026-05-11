"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getSessionUser, logoutUser } from "@/lib/frontend-api";
import type { UserProfile } from "@/lib/frontend-api";

const PUBLIC_LINKS = [
  { href: "/", label: "Home" },
  { href: "/mode", label: "Play Modes" },
  { href: "/friends", label: "Friends" },
  { href: "/broadcast", label: "Broadcasts" },
] as const;

function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, "") || "/";
}

export default function SiteHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const [sessionUser, setSessionUser] = useState<UserProfile | null>(null);
  const normalizedPath = normalizePath(pathname);

  useEffect(() => {
    let isMounted = true;
    void getSessionUser()
      .then((user) => {
        if (!isMounted) {
          return;
        }
        setSessionUser(user);
      });
    return () => {
      isMounted = false;
    };
  }, [normalizedPath]);

  async function handleLogout() {
    await logoutUser();
    setSessionUser(null);
    router.push("/");
    router.refresh();
  }

  const authLinks = useMemo(
    () =>
      sessionUser
        ? [
            { href: "/profile", label: "Profile" },
            { href: "/play?mode=peer", label: "Play" },
          ]
        : [
            { href: "/login", label: "Login" },
            { href: "/signup", label: "Sign Up" },
          ],
    [sessionUser],
  );

  return (
    <header className="app-header">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/" className="mr-2 text-lg font-semibold text-[#2d2a24]">
            Campus Chess
          </Link>
          <nav className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {PUBLIC_LINKS.map((link) => {
              const isActive = normalizedPath === normalizePath(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={isActive ? "nav-link nav-link-active" : "nav-link"}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sessionUser ? (
            <span className="chip">Signed in as {sessionUser.username}</span>
          ) : null}
          {authLinks.map((link) => {
            const isActive = normalizedPath === normalizePath(link.href.split("?")[0] ?? link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                className={isActive ? "nav-link nav-link-active" : "nav-link"}
              >
                {link.label}
              </Link>
            );
          })}
          {sessionUser ? (
            <button type="button" onClick={() => void handleLogout()} className="btn-secondary px-3 py-1.5 text-sm">
              Log out
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
