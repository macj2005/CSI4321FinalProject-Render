import Link from "next/link";

export default function Home() {
  const primaryLinks = [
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
    {
      href: "/test",
      title: "Test Chess Logic",
      description: "Use a dedicated sandbox to test moves, legal-move generation, and FEN states.",
    },
  ];

  return (
    <div className="space-y-6">
      <section className="surface-card p-6">
        <h1 className="text-3xl font-bold tracking-tight">Campus Chess Frontend</h1>
        <p className="mt-3 max-w-2xl text-sm muted-text">
          This build is frontend-only. Auth, friend management, game state, and
          broadcast flows are wired to local mock services with TODO markers for
          future Rust backend networking integration.
        </p>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {primaryLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="surface-card p-5 transition hover:-translate-y-0.5"
          >
            <h2 className="text-base font-semibold">{link.title}</h2>
            <p className="mt-2 text-sm muted-text">{link.description}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
