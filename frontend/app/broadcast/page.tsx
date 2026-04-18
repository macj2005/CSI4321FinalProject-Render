"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { joinGameAsViewer, listBroadcastGames } from "@/lib/frontend-api";
import type { ChessGameRecord } from "@/lib/frontend-api";

const POLL_INTERVAL_MS = 3000;

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected lobby error.";
}

function formatTimestamp(value: string): string {
  return new Date(value).toLocaleString();
}

export default function BroadcastLobbyPage() {
  const router = useRouter();
  const [games, setGames] = useState<ChessGameRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [joiningGameId, setJoiningGameId] = useState<string | null>(null);

  const refreshGames = useCallback(async () => {
    try {
      const activeGames = await listBroadcastGames();
      setGames(activeGames);
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshGames();

    const timer = window.setInterval(() => {
      void refreshGames();
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [refreshGames]);

  async function handleWatch(gameId: string) {
    setJoiningGameId(gameId);
    try {
      await joinGameAsViewer(gameId);
      router.push(`/watch/${gameId}`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
      setJoiningGameId(null);
    }
  }

  return (
    <div className="space-y-4">
      <section className="surface-card p-6">
        <h1 className="text-2xl font-bold">Broadcast Lobby</h1>
        <p className="mt-2 text-sm muted-text">
          Active broadcast games appear here. Click any game to join as a spectator.
        </p>
      </section>

      <section className="surface-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Ongoing Games</h2>
          <button type="button" onClick={() => void refreshGames()} className="btn-secondary px-3 py-1.5 text-sm">
            Refresh list
          </button>
        </div>

        {isLoading ? <p className="text-sm muted-text">Loading games...</p> : null}

        {!isLoading && games.length === 0 ? (
          <p className="text-sm muted-text">
            No active broadcast games yet. Start one from the broadcast mode play page.
          </p>
        ) : null}

        {!isLoading && games.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {games.map((game) => (
              <article key={game.id} className="surface-soft p-4">
                <h3 className="text-sm font-semibold">{game.title}</h3>
                <p className="mt-1 text-xs muted-text">Host: {game.hostName}</p>
                <p className="mt-1 text-xs muted-text">
                  Turn: {game.turn === "w" ? "White" : "Black"}
                </p>
                <p className="mt-1 text-xs muted-text">Moves: {game.moveHistory.length}</p>
                <p className="mt-1 text-xs muted-text">Viewers: {game.viewerCount}</p>
                <p className="mt-1 text-xs muted-text">Updated: {formatTimestamp(game.updatedAt)}</p>

                <button
                  type="button"
                  onClick={() => void handleWatch(game.id)}
                  disabled={joiningGameId === game.id}
                  className="btn-primary mt-3 px-3 py-1.5 text-sm"
                >
                  {joiningGameId === game.id ? "Joining..." : "Watch game"}
                </button>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      {errorMessage ? <section className="status-error p-4 text-sm">{errorMessage}</section> : null}
    </div>
  );
}
