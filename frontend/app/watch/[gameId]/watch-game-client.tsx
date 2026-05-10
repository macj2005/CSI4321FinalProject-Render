"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Chessboard } from "react-chessboard";
import { getGameById, joinGameAsViewer } from "@/lib/frontend-api";
import type { ChessGameRecord } from "@/lib/frontend-api";

const POLL_INTERVAL_MS = 2500;

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected spectator error.";
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

export default function WatchGameClient({ gameId }: { gameId: string }) {
  const [game, setGame] = useState<ChessGameRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<
    Array<{ sender: string; text: string; sentAt: string }>
  >([]);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const refreshGame = useCallback(async () => {
    try {
      const loadedGame = await getGameById(gameId);
      if (!loadedGame) {
        setGame(null);
        setErrorMessage("Game not found.");
        return;
      }
      setGame(loadedGame);
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    let isMounted = true;

    async function initializeViewer() {
      try {
        // TODO: Replace polling + join increment with Rust backend streaming subscription.
        await joinGameAsViewer(gameId);
      } catch (error) {
        if (isMounted) {
          setErrorMessage(getErrorMessage(error));
        }
      }

      if (isMounted) {
        await refreshGame();
      }
    }

    void initializeViewer();
    const timer = window.setInterval(() => {
      void refreshGame();
    }, POLL_INTERVAL_MS);

    return () => {
      isMounted = false;
      window.clearInterval(timer);
    };
  }, [gameId, refreshGame]);

  useEffect(() => {
    const chatBox = chatScrollRef.current;
    if (!chatBox) {
      return;
    }
    chatBox.scrollTop = chatBox.scrollHeight;
  }, [chatMessages]);

  function handleSendChat() {
    if (!chatInput.trim()) {
      return;
    }
    setChatMessages((current) => [
      ...current,
      {
        sender: "Viewer",
        text: chatInput.trim(),
        sentAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
    setChatInput("");
    // TODO: Replace with Rust backend realtime chat for spectators.
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(260px,760px)_minmax(420px,1fr)] xl:grid-cols-[minmax(280px,780px)_minmax(500px,1fr)]">
      <section className="surface-card p-4 md:p-6">
        <h1 className="mb-2 text-xl font-bold">Spectator View</h1>
        <p className="mb-4 text-sm muted-text">Read-only live board for broadcast game {gameId}</p>
        {isLoading ? <p className="text-sm muted-text">Loading game...</p> : null}
        {game ? (
          <div className="w-full max-w-[560px]">
            <Chessboard
              options={{
                id: `spectator-board-${game.id}`,
                position: game.fen.split(" ")[0] ?? game.fen,
                allowDragging: false,
              }}
            />
          </div>
        ) : null}
      </section>

      <aside className="space-y-4">
        <section className="surface-card p-5">
          <h2 className="text-base font-semibold">Broadcast Details</h2>
          {game ? (
            <>
              <p className="mt-2 text-sm muted-text">Title: {game.title}</p>
              <p className="mt-1 text-sm muted-text">Host: {game.hostName}</p>
              <p className="mt-1 text-sm muted-text">
                Turn: {game.turn === "w" ? "White" : "Black"}
              </p>
              <p className="mt-1 text-sm muted-text">Status: {game.status}</p>
              <p className="mt-1 text-sm muted-text">Viewers: {game.viewerCount}</p>
              <p className="mt-1 text-xs muted-text">
                Last updated: {formatTimestamp(game.updatedAt)}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm muted-text">No game data available.</p>
          )}
          <button type="button" onClick={() => void refreshGame()} className="btn-secondary mt-3 px-3 py-1.5 text-sm">
            Refresh
          </button>
          <Link href="/broadcast" className="link-primary ml-3 text-sm">
            Back to lobby
          </Link>
        </section>

        <section className="surface-card p-5">
          <h2 className="text-base font-semibold">Move History</h2>
          {game && game.moveHistory.length > 0 ? (
            <ol className="mt-2 max-h-40 space-y-1 overflow-auto text-sm">
              {game.moveHistory.map((move, index) => (
                <li key={`${move}-${index}`}>
                  {index + 1}. {move}
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-sm muted-text">No moves yet.</p>
          )}
        </section>

        <section className="surface-card p-5">
          <h2 className="text-base font-semibold">Live Chat</h2>
          <p className="mt-2 text-xs muted-text">
            TODO: Connect this spectator chat to Rust backend realtime messaging.
          </p>
          <div ref={chatScrollRef} className="mt-3 max-h-64 space-y-2 overflow-auto rounded border border-slate-200 bg-slate-50 p-2">
            {chatMessages.length === 0 ? (
              <p className="text-sm muted-text">No messages yet.</p>
            ) : (
              chatMessages.map((message, index) => (
                <div key={`${message.sentAt}-${index}`} className="rounded bg-white px-2 py-1 text-sm">
                  <p className="font-medium">
                    {message.sender}{" "}
                    <span className="text-xs font-normal muted-text">{message.sentAt}</span>
                  </p>
                  <p>{message.text}</p>
                </div>
              ))
            )}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(event) => setChatInput(event.target.value)}
              className="input-field"
              placeholder="Type a message..."
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleSendChat();
                }
              }}
            />
            <button type="button" className="btn-secondary px-3 py-2 text-sm" onClick={handleSendChat}>
              Send
            </button>
          </div>
        </section>

        {errorMessage ? <section className="status-error p-4 text-sm">{errorMessage}</section> : null}
      </aside>
    </div>
  );
}
