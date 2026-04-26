"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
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
  getLegalMovesFrom,
  isBoardSquare,
  positionFromFen,
  positionToFen,
  tryMove,
} from "@/lib/chess";
import type { ChessPosition, PromotionPiece, Square } from "@/lib/chess";

const DEFAULT_HOST_NAME = "Guest";
const PROMOTION_CHOICES: PromotionPiece[] = ["q", "r", "b", "n"];
const PIECE_ICONS = {
  w: { p: "♙", n: "♘", b: "♗", r: "♖", q: "♕", k: "♔" },
  b: { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" },
} as const;
const INITIAL_COUNTS = {
  w: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 },
  b: { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 },
} as const;
const PIECE_ORDER = ["q", "r", "b", "n", "p"] as const;
const TIME_CONTROL_OPTIONS = [
  { value: "none", label: "No time limit", totalSeconds: null },
  { value: "one-minute", label: "1 minute", totalSeconds: 60 },
  { value: "three-minutes", label: "3 minutes", totalSeconds: 180 },
  { value: "five-minutes", label: "5 minutes", totalSeconds: 300 },
  { value: "ten-minutes", label: "10 minutes", totalSeconds: 600 },
] as const;
const DEFAULT_TIME_CONTROL_VALUE = "ten-minutes";

type TimeControlOption = (typeof TIME_CONTROL_OPTIONS)[number];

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

function getCapturedPieces(position: ChessPosition, color: "w" | "b"): string[] {
  const current = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  for (const piece of Object.values(position.board)) {
    if (!piece || piece.color !== color) {
      continue;
    }
    current[piece.kind] += 1;
  }

  const captured: string[] = [];
  for (const kind of PIECE_ORDER) {
    const missing = INITIAL_COUNTS[color][kind] - current[kind];
    for (let index = 0; index < missing; index += 1) {
      captured.push(PIECE_ICONS[color][kind]);
    }
  }
  return captured;
}

function getTimeControl(value: string): TimeControlOption {
  return (
    TIME_CONTROL_OPTIONS.find((option) => option.value === value) ??
    TIME_CONTROL_OPTIONS.find((option) => option.value === DEFAULT_TIME_CONTROL_VALUE) ??
    TIME_CONTROL_OPTIONS[0]
  );
}

function formatClock(secondsRemaining: number): string {
  const safeSeconds = Math.max(0, secondsRemaining);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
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
  const [selectedSquare, setSelectedSquare] = useState("");
  const [resultBanner, setResultBanner] = useState<{
    type: "win" | "loss";
    message: string;
  } | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
  } | null>(null);
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [pendingTimeControlValue, setPendingTimeControlValue] = useState(DEFAULT_TIME_CONTROL_VALUE);
  const [activeTimeControlValue, setActiveTimeControlValue] = useState(DEFAULT_TIME_CONTROL_VALUE);
  const [whiteTimeLeft, setWhiteTimeLeft] = useState<number | null>(null);
  const [blackTimeLeft, setBlackTimeLeft] = useState<number | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<
    Array<{ sender: string; text: string; sentAt: string }>
  >([]);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let isMounted = true;
    const initial = createInitialPosition();
    setGame(null);
    setPosition(initial);
    setMoveHistory([]);
    setErrorMessage("");
    setSelectedFriend(null);
    setSelectedSquare("");
    setPendingPromotion(null);
    setShowSetupModal(false);
    setChatMessages([]);
    setChatInput("");
    setPendingTimeControlValue(DEFAULT_TIME_CONTROL_VALUE);
    setActiveTimeControlValue(DEFAULT_TIME_CONTROL_VALUE);
    setWhiteTimeLeft(null);
    setBlackTimeLeft(null);
    setResultBanner(null);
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

  const currentFen = useMemo(() => positionToFen(position), [position]);
  const boardPlacement = useMemo(() => currentFen.split(" ")[0] ?? currentFen, [currentFen]);
  const gamePhase = getGamePhase(position);
  const gameInProgress = game !== null && game.status === "active" && gamePhase === "active";
  const piecesDraggable = gameInProgress;
  const canStartGame = !(selectedMode === "peer" && !selectedFriend);
  const activeTimeControl = useMemo(() => getTimeControl(activeTimeControlValue), [activeTimeControlValue]);
  const pendingTimeControl = useMemo(() => getTimeControl(pendingTimeControlValue), [pendingTimeControlValue]);

  useEffect(() => {
    const chatBox = chatScrollRef.current;
    if (!chatBox) {
      return;
    }
    chatBox.scrollTop = chatBox.scrollHeight;
  }, [chatMessages]);

  useEffect(() => {
    if (!gameInProgress || activeTimeControl.totalSeconds === null) {
      return;
    }
    const timer = window.setInterval(() => {
      if (position.turn === "w") {
        setWhiteTimeLeft((current) => {
          if (current === null) {
            return null;
          }
          return Math.max(0, current - 1);
        });
      } else {
        setBlackTimeLeft((current) => {
          if (current === null) {
            return null;
          }
          return Math.max(0, current - 1);
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeTimeControl.totalSeconds, gameInProgress, position.turn]);

  useEffect(() => {
    if (!gameInProgress || activeTimeControl.totalSeconds === null) {
      return;
    }
    if (whiteTimeLeft === 0 || blackTimeLeft === 0) {
      const flaggedColor = whiteTimeLeft === 0 ? "White" : "Black";
      setGame((current) =>
        current
          ? {
              ...current,
              status: "finished",
              updatedAt: new Date().toISOString(),
            }
          : current,
      );
      setResultBanner({
        type: flaggedColor === "White" ? "loss" : "win",
        message: `${flaggedColor} ran out of time.`,
      });
      setStatusText(`Game over by timeout (${activeTimeControl.label}).`);
      if (game) {
        void updateGameState({
          gameId: game.id,
          fen: currentFen,
          turn: position.turn,
          moveHistory,
          status: "finished",
        }).catch((error) => {
          setErrorMessage(getErrorMessage(error));
        });
      }
    }
  }, [
    activeTimeControl.label,
    activeTimeControl.totalSeconds,
    blackTimeLeft,
    currentFen,
    game,
    gameInProgress,
    moveHistory,
    position.turn,
    whiteTimeLeft,
  ]);

  const selectedLegalMoves = useMemo(() => {
    if (!isBoardSquare(selectedSquare)) {
      return [];
    }
    return getLegalMovesFrom(position, selectedSquare);
  }, [position, selectedSquare]);

  const captureSquares = useMemo(() => {
    if (!isBoardSquare(selectedSquare)) {
      return new Set<string>();
    }
    const selectedPiece = position.board[selectedSquare];
    if (!selectedPiece) {
      return new Set<string>();
    }

    const captures = new Set<string>();
    for (const moveSquare of selectedLegalMoves) {
      const targetPiece = position.board[moveSquare as Square];
      const isEnPassantCapture =
        selectedPiece.kind === "p" &&
        position.enPassant === moveSquare &&
        selectedSquare[0] !== moveSquare[0] &&
        !targetPiece;
      if ((targetPiece && targetPiece.color !== selectedPiece.color) || isEnPassantCapture) {
        captures.add(moveSquare);
      }
    }
    return captures;
  }, [position, selectedLegalMoves, selectedSquare]);

  const squareStyles = useMemo<Record<string, CSSProperties>>(() => {
    const styles: Record<string, CSSProperties> = {};
    if (isBoardSquare(selectedSquare)) {
      styles[selectedSquare] = {
        boxShadow: "inset 0 0 0 3px rgba(31, 111, 84, 0.6)",
      };
    }

    for (const moveSquare of selectedLegalMoves) {
      if (captureSquares.has(moveSquare)) {
        styles[moveSquare] = {
          ...(styles[moveSquare] ?? {}),
          background:
            "radial-gradient(circle, rgba(220, 53, 69, 0.42) 0%, rgba(220, 53, 69, 0.42) 36%, rgba(0, 0, 0, 0) 40%)",
          boxShadow: "inset 0 0 0 2px rgba(220, 53, 69, 0.55)",
        };
      } else {
        styles[moveSquare] = {
          ...(styles[moveSquare] ?? {}),
          background:
            "radial-gradient(circle, rgba(31, 111, 84, 0.35) 0%, rgba(31, 111, 84, 0.35) 18%, rgba(0, 0, 0, 0) 22%)",
        };
      }
    }
    return styles;
  }, [captureSquares, selectedLegalMoves, selectedSquare]);

  const capturedWhitePieces = useMemo(() => getCapturedPieces(position, "w"), [position]);
  const capturedBlackPieces = useMemo(() => getCapturedPieces(position, "b"), [position]);

  function isPromotionMove(fromSquare: Square, targetSquare: Square): boolean {
    const piece = position.board[fromSquare];
    if (!piece || piece.kind !== "p") {
      return false;
    }
    return targetSquare.endsWith(piece.color === "w" ? "8" : "1");
  }

  function applyMove(
    sourceSquare: Square,
    targetSquare: Square,
    promotion?: PromotionPiece,
    forceApply = false,
  ): boolean {
    if (!game) {
      setErrorMessage("Start a game before moving pieces.");
      return false;
    }
    if (game.status !== "active" || getGamePhase(position) !== "active") {
      setErrorMessage("This game has ended. Start a new game to continue.");
      return false;
    }

    if (!forceApply && isPromotionMove(sourceSquare, targetSquare)) {
      setPendingPromotion({ from: sourceSquare, to: targetSquare });
      setStatusText("Choose a promotion piece (Queen, Rook, Bishop, Knight).");
      return false;
    }

    const moveResult = tryMove(position, sourceSquare, targetSquare, promotion);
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
    const winnerColor = nextPosition.turn === "w" ? "b" : "w";
    const youAreWhite = true;
    const youWon = (youAreWhite && winnerColor === "w") || (!youAreWhite && winnerColor === "b");

    setPosition(nextPosition);
    setMoveHistory(nextHistory);
    setSelectedSquare("");
    setPendingPromotion(null);
    if (phase === "checkmate") {
      setResultBanner({
        type: youWon ? "win" : "loss",
        message: youWon
          ? "You won by checkmate."
          : `You lost by checkmate${selectedFriend ? ` to ${selectedFriend.displayName}` : "."}`,
      });
    } else {
      setResultBanner(null);
    }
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

  function onPieceDrop(sourceSquare: string, targetSquare: string): boolean {
    if (!isBoardSquare(sourceSquare) || !isBoardSquare(targetSquare)) {
      setErrorMessage("Invalid board coordinates.");
      return false;
    }
    return applyMove(sourceSquare, targetSquare);
  }

  function onSquareClick(square: string): void {
    if (!isBoardSquare(square)) {
      return;
    }

    if (isBoardSquare(selectedSquare) && selectedLegalMoves.includes(square)) {
      void applyMove(selectedSquare, square);
      return;
    }

    const piece = position.board[square];
    if (piece && piece.color === position.turn) {
      setSelectedSquare((current) => (current === square ? "" : square));
      return;
    }

    setSelectedSquare("");
  }

  async function handleStartGame(timeControlValue: string) {
    setErrorMessage("");
    setIsStarting(true);
    try {
      if (selectedMode === "peer" && !selectedFriend) {
        throw new Error("Pick a friend before starting a peer-to-peer game.");
      }

      const selectedTimeControl = getTimeControl(timeControlValue);
      const user = await getSessionUser();
      const created = await createGame({
        mode: selectedMode,
        hostName: user?.username ?? hostName,
        hostUserId: user?.id ?? null,
        peerFriendId: selectedFriend?.id ?? null,
        peerFriendName: selectedFriend?.displayName ?? null,
        title:
          selectedMode === "broadcast"
            ? `${user?.username ?? hostName}'s broadcast (${selectedTimeControl.label})`
            : `${user?.username ?? hostName} vs ${selectedFriend?.displayName ?? "friend"} (${selectedTimeControl.label})`,
      });

      setGame(created);
      const initialPosition = positionFromFen(created.fen);
      setPosition(initialPosition);
      setMoveHistory([...created.moveHistory]);
      setSelectedSquare("");
      setPendingPromotion(null);
      setShowSetupModal(false);
      setPendingTimeControlValue(timeControlValue);
      setActiveTimeControlValue(timeControlValue);
      setWhiteTimeLeft(selectedTimeControl.totalSeconds);
      setBlackTimeLeft(selectedTimeControl.totalSeconds);
      setChatMessages([]);
      setChatInput("");
      setResultBanner(null);
      setStatusText(
        selectedMode === "broadcast"
          ? `Broadcast is live (${selectedTimeControl.label}). Make a move to update spectators.`
          : `Peer game started against ${selectedFriend?.displayName ?? "your friend"} (${selectedTimeControl.label}).`,
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsStarting(false);
    }
  }

  async function handleForfeit() {
    if (!game || game.status !== "active") {
      return;
    }
    setErrorMessage("");
    const forfeitedBy = position.turn === "w" ? "White" : "Black";
    const nextGame = {
      ...game,
      status: "finished" as const,
      updatedAt: new Date().toISOString(),
    };
    setGame(nextGame);
    setResultBanner({
      type: "loss",
      message: `${forfeitedBy} forfeited. Game over.`,
    });
    setStatusText(`Game ended by forfeit (${activeTimeControl.label}).`);
    try {
      await updateGameState({
        gameId: game.id,
        fen: currentFen,
        turn: position.turn,
        moveHistory,
        status: "finished",
      });
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  }

  function handleSendChat() {
    if (!chatInput.trim()) {
      return;
    }
    const sender = hostName.trim() || "You";
    setChatMessages((current) => [
      ...current,
      {
        sender,
        text: chatInput.trim(),
        sentAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      },
    ]);
    setChatInput("");
    // TODO: Replace with Rust backend broadcast chat publish.
  }

  const modeLabel =
    selectedMode === "broadcast" ? "Broadcast Game" : "Peer-to-Peer Game";

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(260px,760px)_minmax(420px,1fr)] xl:grid-cols-[minmax(280px,780px)_minmax(500px,1fr)]">
      <section className="surface-card p-4 md:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">{modeLabel}</h1>
            <p className="text-sm muted-text">
              Rules are fully enforced in the frontend board state.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowSetupModal(true)}
              disabled={isStarting || !canStartGame || gameInProgress}
              className="btn-primary px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isStarting ? "Starting..." : "Start New Game"}
            </button>
            {gameInProgress ? (
              <button
                type="button"
                onClick={handleForfeit}
                className="rounded border border-red-400 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
              >
                Forfeit
              </button>
            ) : null}
          </div>
        </div>

        {selectedMode === "peer" && !selectedFriend ? (
          <div className="surface-soft mb-4 flex items-center justify-between gap-3 p-3">
            <p className="text-sm muted-text">Pick an opponent from your friend list first.</p>
            <Link href="/friends" className="btn-secondary px-3 py-1.5 text-sm">
              Open friends
            </Link>
          </div>
        ) : null}

        <div className="mt-2 grid w-full max-w-[780px] grid-cols-1 items-start gap-3 md:grid-cols-[92px_minmax(0,560px)_92px] md:gap-4">
          <div className="surface-soft p-2 text-center md:min-h-[560px] md:order-1 order-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide muted-text">Captured by Black</p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1 text-2xl md:flex-col md:items-center">
              {capturedWhitePieces.length > 0 ? capturedWhitePieces.map((piece, index) => <span key={`cw-${piece}-${index}`}>{piece}</span>) : <span className="text-xs muted-text">None</span>}
            </div>
          </div>

          <div className="w-full max-w-[560px] md:order-2 order-1">
            <Chessboard
              options={{
                id: "campus-chess-play-board",
                position: boardPlacement,
                squareStyles,
                onPieceDrop: ({ sourceSquare, targetSquare }) => {
                  if (!targetSquare) {
                    return false;
                  }
                  return onPieceDrop(sourceSquare, targetSquare);
                },
                onSquareClick: ({ square }) => onSquareClick(square),
                allowDragging: piecesDraggable,
              }}
            />
          </div>

          <div className="surface-soft p-2 text-center md:min-h-[560px] md:order-3 order-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide muted-text">Captured by White</p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-1 text-2xl md:flex-col md:items-center">
              {capturedBlackPieces.length > 0 ? capturedBlackPieces.map((piece, index) => <span key={`cb-${piece}-${index}`}>{piece}</span>) : <span className="text-xs muted-text">None</span>}
            </div>
          </div>
        </div>
      </section>

      <aside className="space-y-4 lg:max-w-none">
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
          <p className="mt-1 text-sm muted-text">Time control: {activeTimeControl.label}</p>
          {activeTimeControl.totalSeconds === null ? (
            <p className="mt-1 text-sm muted-text">Clock: disabled</p>
          ) : (
            <>
              <p className="mt-1 text-sm muted-text">White clock: {formatClock(whiteTimeLeft ?? 0)}</p>
              <p className="mt-1 text-sm muted-text">Black clock: {formatClock(blackTimeLeft ?? 0)}</p>
            </>
          )}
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
            <ol className="mt-2 max-h-40 space-y-1 overflow-auto text-sm">
              {moveHistory.map((move, index) => (
                <li key={`${move}-${index}`}>
                  {index + 1}. {move}
                </li>
              ))}
            </ol>
          )}
        </section>

        {selectedMode === "broadcast" ? (
          <section className="surface-card p-5">
            <h2 className="text-base font-semibold">Live Chat</h2>
            <p className="mt-2 text-xs muted-text">
              TODO: Connect to Rust backend realtime chat stream.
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
        ) : null}

        {errorMessage ? <section className="status-error p-4 text-sm">{errorMessage}</section> : null}
        {resultBanner ? (
          <section className={resultBanner.type === "win" ? "status-success p-4 text-sm" : "status-error p-4 text-sm"}>
            {resultBanner.message}
          </section>
        ) : null}
      </aside>

      {showSetupModal ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <div className="surface-card w-full max-w-sm p-5">
            <h2 className="text-lg font-semibold">Game Settings</h2>
            <p className="mt-2 text-sm muted-text">Choose a time control before the game starts.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
               {TIME_CONTROL_OPTIONS.map((option) => (
                 <button
                  key={option.value}
                  type="button"
                  onClick={() => setPendingTimeControlValue(option.value)}
                  className={
                    pendingTimeControlValue === option.value
                      ? "rounded border border-emerald-500 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700"
                      : "btn-secondary px-3 py-2 text-sm"
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-3 py-2 text-sm"
                onClick={() => setShowSetupModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary px-3 py-2 text-sm"
                disabled={isStarting}
                onClick={() => void handleStartGame(pendingTimeControl.value)}
              >
                {isStarting ? "Starting..." : "Start Game"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {pendingPromotion ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <div className="surface-card w-full max-w-sm p-5">
            <h2 className="text-lg font-semibold">Choose Promotion Piece</h2>
            <p className="mt-2 text-sm muted-text">
              Your pawn reached the last rank. Choose a piece:
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {PROMOTION_CHOICES.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  className="btn-primary px-3 py-2 text-sm"
                  onClick={() => {
                    const pending = pendingPromotion;
                    setPendingPromotion(null);
                    if (!pending) {
                      return;
                    }
                    void applyMove(pending.from, pending.to, choice, true);
                  }}
                >
                  {choice === "q"
                    ? "Queen"
                    : choice === "r"
                      ? "Rook"
                      : choice === "b"
                        ? "Bishop"
                        : "Knight"}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
