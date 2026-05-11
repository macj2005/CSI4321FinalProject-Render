import Link from "next/link";

export default function Home() {
  const primaryLinks = [
    {
      href: "/profile",
      title: "Your Profile",
      description: "Manage your account and jump into games quickly.",
    },
    {
      href: "/friends",
      title: "Friends",
      description: "Manage your friend list and launch peer-to-peer challenges.",
    },
    {
      href: "/play?mode=peer",
      title: "Peer-to-Peer Game",
      description: "Play a legal-rules chess game versus a selected friend.",
    },
    {
      href: "/play?mode=broadcast",
      title: "Broadcast Game",
      description: "Host a game that spectators can discover and watch.",
    },
    {
      href: "/broadcast",
      title: "Watch Broadcasts",
      description: "See active games and join as a spectator.",
    },
  ];

  return (
    <div className="space-y-6">
      <section className="surface-card p-6 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] muted-text">Campus Chess</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
          Play, Broadcast, and Watch in Real Time
        </h1>
        <p className="mt-3 max-w-2xl text-sm muted-text">
          Challenge friends, host live games, and follow every move with a clean,
          modern interface built for fast gameplay.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link href="/mode" className="btn-primary px-4 py-2 text-sm">
            Start playing
          </Link>
          <Link href="/broadcast" className="btn-secondary px-4 py-2 text-sm">
            Watch live games
          </Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {primaryLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="surface-card p-5 transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <h2 className="text-base font-semibold">{link.title}</h2>
            <p className="mt-2 text-sm muted-text">{link.description}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
