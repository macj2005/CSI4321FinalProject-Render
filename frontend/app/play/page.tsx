"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Chessboard } from "react-chessboard";
import {
  createGame,
  getFriendById,
  getSessionUser,
  updateGameState,
} from "@/lib/frontend-api";
import type { ChessGameRecord, FriendProfile, GameMode } from "@/lib/frontend-api";
import {
  createInitialPosition,
  getGamePhase,
  isBoardSquare,
  positionFromFen,
  positionToFen,
  tryMove,
} from "@/lib/chess";
import type { ChessPosition } from "@/lib/chess";

const DEFAULT_HOST_NAME = "Guest";

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected game error.";
}

function describePhase(phase: ReturnType<typeof getGamePhase>): string {
  if (phase === "checkmate") {
    return "Checkmate";
  }
  if (phase === "stalemate") {
    return "Stalemate";
  }
  return "Active";
}

export default function PlayPage() {
  const searchParams = useSearchParams();
  const selectedMode = useMemo<GameMode>(
    () => (searchParams.get("mode") === "broadcast" ? "broadcast" : "peer"),
    [searchParams],
  );
  const selectedFriendId = useMemo(() => searchParams.get("friendId"), [searchParams]);

  const [hostName, setHostName] = useState(DEFAULT_HOST_NAME);
  const [selectedFriend, setSelectedFriend] = useState<FriendProfile | null>(null);
  const [game, setGame] = useState<ChessGameRecord | null>(null);
  const [position, setPosition] = useState<ChessPosition>(() => createInitialPosition());
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const [statusText, setStatusText] = useState("Start a new game to begin.");
  const [errorMessage, setErrorMessage] = useState("");
  const [isStarting, setIsStarting] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const initial = createInitialPosition();
    setGame(null);
    setPosition(initial);
    setMoveHistory([]);
    setErrorMessage("");
    setSelectedFriend(null);
    setStatusText(
      selectedMode === "peer"
        ? "Choose a friend to start a peer-to-peer game."
        : "Start a new game to begin.",
    );

    async function loadFriendContext() {
      if (selectedMode !== "peer" || !selectedFriendId) {
        return;
      }

      try {
        const friend = await getFriendById(selectedFriendId);
        if (!isMounted) {
          return;
        }
        if (!friend) {
          setStatusText("Choose a friend from the friend list.");
          setErrorMessage("Selected friend could not be found.");
          return;
        }
        setSelectedFriend(friend);
        setStatusText(`Ready to start a peer game versus ${friend.displayName}.`);
      } catch (error) {
        if (!isMounted) {
          return;
        }
        setErrorMessage(getErrorMessage(error));
      }
    }

    void loadFriendContext();
    return () => {
      isMounted = false;
    };
  }, [selectedMode, selectedFriendId]);

  useEffect(() => {
    let isMounted = true;
    void getSessionUser().then((user) => {
      if (!isMounted || !user) {
        return;
      }
      setHostName(user.username);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  async function handleStartGame() {
    setErrorMessage("");
    setIsStarting(true);
    try {
      if (selectedMode === "peer" && !selectedFriend) {
        throw new Error("Pick a friend before starting a peer-to-peer game.");
      }

      const user = await getSessionUser();
      const created = await createGame({
        mode: selectedMode,
        hostName: user?.username ?? hostName,
        hostUserId: user?.id ?? null,
        peerFriendId: selectedFriend?.id ?? null,
        peerFriendName: selectedFriend?.displayName ?? null,
      });

      setGame(created);
      const initialPosition = positionFromFen(created.fen);
      setPosition(initialPosition);
      setMoveHistory([...created.moveHistory]);
      setStatusText(
        selectedMode === "broadcast"
          ? "Broadcast is live. Make a move to update spectators."
          : `Peer game started against ${selectedFriend?.displayName ?? "your friend"}.`,
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsStarting(false);
    }
  }

  function onPieceDrop(sourceSquare: string, targetSquare: string): boolean {
    if (!game) {
      setErrorMessage("Start a game before moving pieces.");
      return false;
    }
    if (game.status !== "active" || getGamePhase(position) !== "active") {
      setErrorMessage("This game has ended. Start a new game to continue.");
      return false;
    }

    if (!isBoardSquare(sourceSquare) || !isBoardSquare(targetSquare)) {
      setErrorMessage("Invalid board coordinates.");
      return false;
    }

    const moveResult = tryMove(position, sourceSquare, targetSquare);
    if (!moveResult) {
      setErrorMessage("Illegal move.");
      return false;
    }

    setErrorMessage("");
    const nextPosition = moveResult.next;
    const nextFen = positionToFen(nextPosition);
    const nextHistory = [...moveHistory, moveResult.move];
    const phase = getGamePhase(nextPosition);
    const nextStatus = phase === "active" ? "active" : "finished";

    setPosition(nextPosition);
    setMoveHistory(nextHistory);
    setStatusText(
      phase === "active"
        ? `Move accepted. ${nextPosition.turn === "w" ? "White" : "Black"} to move.`
        : `Game over: ${describePhase(phase)}.`,
    );
    setGame((current) =>
      current
        ? {
            ...current,
            fen: nextFen,
            turn: nextPosition.turn,
            moveHistory: nextHistory,
            status: nextStatus,
            updatedAt: new Date().toISOString(),
          }
        : current,
    );

    void updateGameState({
      gameId: game.id,
      fen: nextFen,
      turn: nextPosition.turn,
      moveHistory: nextHistory,
      status: nextStatus,
    }).catch((error) => {
      setErrorMessage(getErrorMessage(error));
    });

    return true;
  }

  const modeLabel =
    selectedMode === "broadcast" ? "Broadcast Game" : "Peer-to-Peer Game";
  const gamePhase = getGamePhase(position);
  const piecesDraggable = game !== null && game.status === "active" && gamePhase === "active";
  const canStartGame = !(selectedMode === "peer" && !selectedFriend);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(320px,560px)_minmax(260px,1fr)]">
      <section className="surface-card p-4 md:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">{modeLabel}</h1>
            <p className="text-sm muted-text">
              Rules are fully enforced in the frontend board state.
            </p>
          </div>
          <button
            type="button"
            onClick={handleStartGame}
            disabled={isStarting || !canStartGame}
            className="btn-primary px-4 py-2 text-sm"
          >
            {isStarting ? "Starting..." : "Start New Game"}
          </button>
        </div>

        {selectedMode === "peer" && !selectedFriend ? (
          <div className="surface-soft mb-4 flex items-center justify-between gap-3 p-3">
            <p className="text-sm muted-text">Pick an opponent from your friend list first.</p>
            <Link href="/friends" className="btn-secondary px-3 py-1.5 text-sm">
              Open friends
            </Link>
          </div>
        ) : null}

        <div className="mx-auto w-full max-w-[560px]">
          <Chessboard
            id="campus-chess-play-board"
            position={positionToFen(position)}
            onPieceDrop={onPieceDrop}
            arePiecesDraggable={piecesDraggable}
          />
        </div>
      </section>

      <aside className="space-y-4">
        <section className="surface-card p-5">
          <h2 className="text-base font-semibold">Session</h2>
          <p className="mt-2 text-sm muted-text">Host: {hostName}</p>
          {selectedMode === "peer" ? (
            <p className="mt-1 text-sm muted-text">
              Opponent: {selectedFriend ? selectedFriend.displayName : "Not selected"}
            </p>
          ) : null}
          <p className="mt-1 text-sm muted-text">
            Turn: {position.turn === "w" ? "White" : "Black"}
          </p>
          <p className="mt-1 text-sm muted-text">
            Phase: {describePhase(gamePhase)}
          </p>
          {game ? (
            <p className="mt-1 break-all text-xs muted-text">Game ID: {game.id}</p>
          ) : null}
        </section>

        <section className="surface-card p-5">
          <h2 className="text-base font-semibold">Game Status</h2>
          <p className="mt-2 text-sm">{statusText}</p>
          {selectedMode === "broadcast" ? (
            <Link href="/broadcast" className="link-primary mt-3 inline-block text-sm">
              Open broadcast lobby
            </Link>
          ) : (
            <Link href="/friends" className="link-primary mt-3 inline-block text-sm">
              Manage friends
            </Link>
          )}
        </section>

        <section className="surface-card p-5">
          <h2 className="text-base font-semibold">Move History</h2>
          {moveHistory.length === 0 ? (
            <p className="mt-2 text-sm muted-text">No moves yet.</p>
          ) : (
            <ol className="mt-2 max-h-72 space-y-1 overflow-auto text-sm">
              {moveHistory.map((move, index) => (
                <li key={`${move}-${index}`}>
                  {index + 1}. {move}
                </li>
              ))}
            </ol>
          )}
        </section>

        {errorMessage ? <section className="status-error p-4 text-sm">{errorMessage}</section> : null}
      </aside>
    </div>
  );
}
