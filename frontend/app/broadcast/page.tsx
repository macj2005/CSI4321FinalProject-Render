"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { joinGameAsViewer, listBroadcastGames } from "@/lib/frontend-api";
import { useAuthGuard } from "@/lib/use-auth-guard";
import type { ChessGameRecord } from "@/lib/frontend-api";

const POLL_INTERVAL_MS = 3000;

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected lobby error.";
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

export default function BroadcastLobbyPage() {
  const { isChecking } = useAuthGuard();
  const router = useRouter();
  const [games, setGames] = useState<ChessGameRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [joiningGameId, setJoiningGameId] = useState<string | null>(null);
  const [showMyWebcam, setShowMyWebcam] = useState(false);
  const [showOpponentWebcam, setShowOpponentWebcam] = useState(false);
  const [webcamError, setWebcamError] = useState("");
  const myWebcamRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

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
    if (isChecking) {
      return;
    }
    void refreshGames();

    const timer = window.setInterval(() => {
      void refreshGames();
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [isChecking, refreshGames]);

  useEffect(() => {
    return () => {
      const localStream = localStreamRef.current;
      if (!localStream) {
        return;
      }
      for (const track of localStream.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    };
  }, []);

  if (isChecking) {
    return (
      <section className="surface-card p-6">
        <p className="text-sm muted-text">Loading broadcast lobby...</p>
      </section>
    );
  }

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

  async function toggleMyWebcam() {
    if (showMyWebcam) {
      const localStream = localStreamRef.current;
      if (localStream) {
        for (const track of localStream.getTracks()) {
          track.stop();
        }
      }
      localStreamRef.current = null;
      if (myWebcamRef.current) {
        myWebcamRef.current.srcObject = null;
      }
      setShowMyWebcam(false);
      setWebcamError("");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      localStreamRef.current = stream;
      setShowMyWebcam(true);
      setWebcamError("");
      if (myWebcamRef.current) {
        myWebcamRef.current.srcObject = stream;
      }
    } catch {
      setWebcamError("Camera access was denied or unavailable.");
      setShowMyWebcam(false);
    }
  }

  return (
    <div className="space-y-6 pb-4">
      <section className="surface-card p-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold tracking-tight">Broadcast Lobby</h1>
          <p className="mt-3 text-base muted-text leading-relaxed">
            Watch active chess games with real-time commentary and player webcams. Join as a spectator and follow the action live.
          </p>
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => void toggleMyWebcam()} className="btn-secondary px-4 py-2.5 text-sm font-medium">
              {showMyWebcam ? "Hide My Webcam" : "Show My Webcam"}
            </button>
            <button
              type="button"
              onClick={() => setShowOpponentWebcam((current) => !current)}
              className="btn-secondary px-4 py-2.5 text-sm font-medium"
            >
              {showOpponentWebcam ? "Hide Opponent Webcam" : "Show Opponent Webcam"}
            </button>
          </div>

          {(showMyWebcam || showOpponentWebcam) && (
            <div className="webcam-grid mt-6 pt-4">
              {showMyWebcam ? (
                <article className="webcam-tile">
                  <div className="webcam-frame">
                    <video ref={myWebcamRef} autoPlay muted playsInline className="h-full w-full object-cover" />
                    <p className="webcam-label">Your Webcam</p>
                  </div>
                </article>
              ) : null}
              {showOpponentWebcam ? (
                <article className="webcam-tile">
                  <div className="webcam-frame">
                    <span className="webcam-badge">Placeholder</span>
                    <p className="webcam-label">Opponent Webcam</p>
                  </div>
                </article>
              ) : null}
            </div>
          )}

          {webcamError && <div className="status-error p-4 text-sm font-medium">{webcamError}</div>}
        </div>
      </section>

      <section className="space-y-5">
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="text-xl font-bold">Ongoing Games</h2>
            <p className="mt-1 text-sm muted-text">Click any game below to start watching</p>
          </div>
          <button type="button" onClick={() => void refreshGames()} className="btn-secondary px-4 py-2 text-sm font-medium">
            Refresh
          </button>
        </div>

        {isLoading && <p className="text-sm muted-text px-1 py-8">Loading games...</p>}

        {!isLoading && games.length === 0 && (
          <div className="surface-card p-8 text-center">
            <p className="text-base muted-text">
              No active broadcast games yet. Start one from the broadcast mode play page.
            </p>
          </div>
        )}

        {!isLoading && games.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {games.map((game) => (
              <article key={game.id} className="game-card surface-card group">
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <h3 className="text-lg font-bold group-hover:text-primary transition-colors flex-1">{game.title}</h3>
                    <span className="viewer-badge">
                      👁️ {game.viewerCount}
                    </span>
                  </div>

                  <div className="space-y-2 mb-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs muted-text font-medium">Host</span>
                      <span className="font-semibold text-sm">{game.hostName}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs muted-text font-medium">Current Turn</span>
                      <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold" style={{
                        backgroundColor: game.turn === "w" ? "#f0f0f0" : "#2d2a24",
                        color: game.turn === "w" ? "#2d2a24" : "#f0f0f0"
                      }}>
                        {game.turn === "w" ? "♔ White" : "♚ Black"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs muted-text font-medium">Moves</span>
                      <span className="font-semibold text-sm">{game.moveHistory.length}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs muted-text">
                      <span>Updated</span>
                      <time className="text-xs">{formatTimestamp(game.updatedAt)}</time>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleWatch(game.id)}
                    disabled={joiningGameId === game.id}
                    className="btn-primary w-full px-4 py-2.5 text-sm font-semibold"
                  >
                    {joiningGameId === game.id ? "Joining..." : "Watch Game"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {errorMessage && <section className="status-error p-5 text-sm font-medium">{errorMessage}</section>}
    </div>
  );
}
