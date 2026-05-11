"use client";

import Link from "next/link";
import { useAuthGuard } from "@/lib/use-auth-guard";

export default function ModeSelectionPage() {
  const { isChecking } = useAuthGuard();
  const options = [
    {
      href: "/friends",
      title: "Friend List",
      description: "Pick an opponent from friends before starting peer games.",
      cta: "Open friends",
    },
    {
      href: "/play?mode=peer",
      title: "Peer-to-Peer Match",
      description: "Create a two-player game with legal chess move enforcement.",
      cta: "Start peer game",
    },
    {
      href: "/play?mode=broadcast",
      title: "Broadcast Match",
      description: "Host a game so spectators can watch from the lobby.",
      cta: "Start broadcast game",
    },
    {
      href: "/broadcast",
      title: "Watch Broadcasts",
      description: "Browse active games and join as a spectator.",
      cta: "Open broadcast lobby",
    },
  ];

  if (isChecking) {
    return (
      <section className="surface-card p-6">
        <p className="text-sm muted-text">Loading play modes...</p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="surface-card p-6">
        <h1 className="text-2xl font-bold">Choose a Mode</h1>
        <p className="mt-2 text-sm muted-text">
          Pick how you want to use the app right now: challenge a friend, host
          a broadcast, or watch ongoing games.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {options.map((option) => (
          <article key={option.href} className="surface-card p-5">
            <h2 className="text-base font-semibold">{option.title}</h2>
            <p className="mt-2 text-sm muted-text">{option.description}</p>
            <Link href={option.href} className="btn-primary mt-4 inline-block px-4 py-2 text-sm">
              {option.cta}
            </Link>
          </article>
        ))}
      </section>
    </div>
  );
}
