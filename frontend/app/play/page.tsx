"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Chessboard } from "react-chessboard";
import {
  createGame,
  getFriendById,
  listFriends,
  updateGameState,
} from "@/lib/frontend-api";
import { useAuthGuard } from "@/lib/use-auth-guard";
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

function PlayPageContent() {
  const router = useRouter();
  const { user, isChecking } = useAuthGuard();
  const searchParams = useSearchParams();
  const selectedMode = useMemo<GameMode>(
    () => (searchParams.get("mode") === "broadcast" ? "broadcast" : "peer"),
    [searchParams],
  );
  const selectedFriendId = useMemo(() => searchParams.get("friendId"), [searchParams]);

  const [hostName, setHostName] = useState(DEFAULT_HOST_NAME);
  const [selectedFriend, setSelectedFriend] = useState<FriendProfile | null>(null);
  const [availableFriends, setAvailableFriends] = useState<FriendProfile[]>([]);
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
  const [pendingOpponentKind, setPendingOpponentKind] = useState<"friend" | "random">("friend");
  const [pendingOpponentFriendId, setPendingOpponentFriendId] = useState("");
  const [activeTimeControlValue, setActiveTimeControlValue] = useState(DEFAULT_TIME_CONTROL_VALUE);
  const [whiteTimeLeft, setWhiteTimeLeft] = useState<number | null>(null);
  const [blackTimeLeft, setBlackTimeLeft] = useState<number | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<
    Array<{ sender: string; text: string; sentAt: string }>
  >([]);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const [pendingNavigationHref, setPendingNavigationHref] = useState<string | null>(null);
  const [isLeavingGame, setIsLeavingGame] = useState(false);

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
    setPendingOpponentKind("friend");
    setPendingOpponentFriendId("");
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
        setPendingOpponentKind("friend");
        setPendingOpponentFriendId(friend.id);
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
    if (!user) {
      return;
    }
    setHostName(user.username);
  }, [user]);

  useEffect(() => {
    if (isChecking) {
      return;
    }
    let isMounted = true;
    void listFriends()
      .then((friends) => {
        if (!isMounted) {
          return;
        }
        setAvailableFriends(friends);
        setPendingOpponentFriendId((current) => current || friends[0]?.id || "");
      })
      .catch(() => {
        if (!isMounted) {
          return;
        }
        setAvailableFriends([]);
      });
    return () => {
      isMounted = false;
    };
  }, [isChecking]);

  const currentFen = useMemo(() => positionToFen(position), [position]);
  const boardPlacement = useMemo(() => currentFen.split(" ")[0] ?? currentFen, [currentFen]);
  const gamePhase = getGamePhase(position);
  const gameInProgress = game !== null && game.status === "active" && gamePhase === "active";
  const piecesDraggable = gameInProgress;
  const canStartGame = true;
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

  useEffect(() => {
    function onDocumentClick(event: MouseEvent) {
      if (!gameInProgress) {
        return;
      }
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const link = target.closest("a");
      if (!(link instanceof HTMLAnchorElement)) {
        return;
      }
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#")) {
        return;
      }
      const nextUrl = new URL(link.href, window.location.href);
      const currentUrl = new URL(window.location.href);
      if (nextUrl.origin !== currentUrl.origin) {
        return;
      }
      if (nextUrl.pathname === currentUrl.pathname && nextUrl.search === currentUrl.search) {
        return;
      }
      event.preventDefault();
      setPendingNavigationHref(`${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
    }

    document.addEventListener("click", onDocumentClick, true);
    return () => {
      document.removeEventListener("click", onDocumentClick, true);
    };
  }, [gameInProgress]);

  useEffect(() => {
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!gameInProgress) {
        return;
      }
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [gameInProgress]);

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

  async function handleStartGame(
    timeControlValue: string,
    opponentKind: "friend" | "random",
    opponentFriendId: string,
  ) {
    setErrorMessage("");
    setIsStarting(true);
    try {
      let opponent: FriendProfile | null = null;
      if (opponentKind === "friend") {
        const selected = availableFriends.find((friend) => friend.id === opponentFriendId) ?? null;
        if (!selected) {
          throw new Error("Choose a valid friend for this game.");
        }
        opponent = selected;
      }

      const selectedTimeControl = getTimeControl(timeControlValue);
      const created = await createGame({
        mode: selectedMode,
        hostName: user?.username ?? hostName,
        hostUserId: user?.id ?? null,
        peerFriendId: opponent?.id ?? null,
        peerFriendName: opponent?.displayName ?? "Random Player",
        title:
          selectedMode === "broadcast"
            ? `${user?.username ?? hostName}'s broadcast (${selectedTimeControl.label})`
            : `${user?.username ?? hostName} vs ${opponent?.displayName ?? "Random Player"} (${selectedTimeControl.label})`,
      });

      setSelectedFriend(opponent);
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
          : `Peer game started against ${opponent?.displayName ?? "Random Player"} (${selectedTimeControl.label}).`,
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsStarting(false);
    }
  }

  async function handleForfeit(triggeredByLeavingPage = false) {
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
      message: triggeredByLeavingPage
        ? `You left the game. ${selectedFriend?.displayName ?? "Opponent"} wins by forfeit.`
        : `${forfeitedBy} forfeited. ${selectedFriend?.displayName ?? "Opponent"} wins.`,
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

  async function handleConfirmLeaveGame() {
    if (!pendingNavigationHref) {
      return;
    }
    setIsLeavingGame(true);
    try {
      await handleForfeit(true);
      router.push(pendingNavigationHref);
    } finally {
      setIsLeavingGame(false);
      setPendingNavigationHref(null);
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

  if (isChecking) {
    return (
      <section className="surface-card p-6">
        <p className="text-sm muted-text">Loading your game space...</p>
      </section>
    );
  }

  if (selectedMode === "broadcast") {
    return (
      <div className="space-y-6">
        {/* Broadcast Header */}
        <section className="surface-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <h1 className="text-3xl font-bold">Broadcast Match</h1>
                {gameInProgress && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                    <span className="flex h-2.5 w-2.5 animate-pulse rounded-full bg-red-500"></span>
                    LIVE
                  </span>
                )}
              </div>
              <p className="text-base muted-text">
                Your broadcast is live. Spectators are watching your moves in real-time.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setPendingOpponentKind("random");
                  setShowSetupModal(true);
                }}
                disabled={isStarting || !canStartGame || gameInProgress}
                className="btn-primary px-4 py-2.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isStarting ? "Starting..." : "Start New Game"}
              </button>
              {gameInProgress ? (
                <button
                  type="button"
                  onClick={() => void handleForfeit(false)}
                  className="rounded border border-red-400 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100"
                >
                  Forfeit
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {/* Main Content Grid */}
        <div className="grid gap-6 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_380px]">
          {/* Board and Info */}
          <div className="space-y-6">
            {/* Chess Board - Much Larger */}
            <section className="surface-card p-6">
              <div className="w-full">
                <div className="mx-auto w-full">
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
              </div>
            </section>

            {/* Session Info - Below Board */}
            <section className="surface-card p-5">
              <h2 className="text-lg font-bold mb-4">Session Details</h2>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-2">
                <div className="p-3 rounded-lg bg-surface-soft border border-border">
                  <p className="text-xs font-medium muted-text mb-1">Host</p>
                  <p className="font-semibold text-sm">{hostName}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-soft border border-border">
                  <p className="text-xs font-medium muted-text mb-1">Turn</p>
                  <p className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-semibold" style={{
                    backgroundColor: position.turn === "w" ? "#f0f0f0" : "#2d2a24",
                    color: position.turn === "w" ? "#2d2a24" : "#f0f0f0"
                  }}>
                    <span>{position.turn === "w" ? "♔" : "♚"}</span>
                    {position.turn === "w" ? "White" : "Black"}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-surface-soft border border-border">
                  <p className="text-xs font-medium muted-text mb-1">Moves</p>
                  <p className="font-semibold text-sm">{moveHistory.length}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-soft border border-border">
                  <p className="text-xs font-medium muted-text mb-1">Time Control</p>
                  <p className="font-semibold text-sm">{activeTimeControl.label}</p>
                </div>
                <div className="p-3 rounded-lg bg-surface-soft border border-border">
                  <p className="text-xs font-medium muted-text mb-1">Phase</p>
                  <p className="font-semibold text-sm">{describePhase(gamePhase)}</p>
                </div>
                {activeTimeControl.totalSeconds !== null && (
                  <>
                    <div className="p-3 rounded-lg bg-surface-soft border border-border">
                      <p className="text-xs font-medium muted-text mb-1">White Clock</p>
                      <p className="font-mono font-bold text-sm">{formatClock(whiteTimeLeft ?? 0)}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-surface-soft border border-border">
                      <p className="text-xs font-medium muted-text mb-1">Black Clock</p>
                      <p className="font-mono font-bold text-sm">{formatClock(blackTimeLeft ?? 0)}</p>
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Move History */}
            {moveHistory.length > 0 && (
              <section className="surface-card p-5">
                <h2 className="text-base font-bold mb-3">📝 Move History</h2>
                <ol className="grid grid-cols-2 gap-2 md:grid-cols-4 text-sm">
                  {moveHistory.map((move, index) => (
                    <li key={`${move}-${index}`} className="bg-surface-soft border border-border rounded px-2.5 py-1.5">
                      <span className="text-xs font-bold muted-text">{Math.floor(index / 2) + 1}{index % 2 === 0 ? "." : "..."}</span>
                      <span className="font-semibold ml-1">{move}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>

          {/* Right Sidebar - Chat and Status */}
          <div className="space-y-6">
            {/* Live Chat */}
            <section className="surface-card broadcast-chat-section flex flex-col p-5 lg:h-[700px]">
              <div className="mb-4 flex items-center gap-2">
                <div className="flex h-2.5 w-2.5 animate-pulse rounded-full bg-red-500"></div>
                <h2 className="text-base font-bold">Live Chat</h2>
              </div>
              <div
                ref={chatScrollRef}
                className="broadcast-messages flex-1 space-y-2.5 overflow-y-auto mb-4"
              >
                {chatMessages.length === 0 ? (
                  <div className="flex h-full items-center justify-center">
                    <p className="text-center text-sm muted-text">Be the first to chat!</p>
                  </div>
                ) : (
                  chatMessages.map((message, index) => (
                    <div key={`${message.sentAt}-${index}`} className="broadcast-message">
                      <div className="flex items-baseline gap-2">
                        <p className="font-semibold text-xs text-foreground">{message.sender}</p>
                        <p className="text-xs muted-text">{message.sentAt}</p>
                      </div>
                      <p className="mt-1 break-words text-sm leading-relaxed">{message.text}</p>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-2 pt-3 border-t border-border">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  className="input-field text-sm"
                  placeholder="Chat..."
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleSendChat();
                    }
                  }}
                />
                <button type="button" className="btn-secondary px-3 py-2 text-sm font-medium whitespace-nowrap" onClick={handleSendChat}>
                  Send
                </button>
              </div>
            </section>

            {/* Game Status */}
            {(errorMessage || resultBanner) && (
              <section className={resultBanner?.type === "win" ? "status-success p-4 text-sm font-medium rounded-lg" : errorMessage ? "status-error p-4 text-sm font-medium rounded-lg" : ""}>
                {resultBanner ? resultBanner.message : errorMessage}
              </section>
            )}

            {/* Broadcast Link */}
            {!gameInProgress && (
              <section className="surface-card p-5 text-center">
                <Link href="/broadcast" className="link-primary inline-flex items-center gap-1.5 text-sm font-medium justify-center">
                  <span>👁️</span> View Lobby
                </Link>
              </section>
            )}
          </div>
        </div>

        {showSetupModal ? (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
            <div className="surface-card w-full max-w-xl p-5">
              <h2 className="text-lg font-semibold">Game Settings</h2>
              <p className="mt-2 text-sm muted-text">
                Choose a time control and your opponent before the game starts.
              </p>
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
              <div className="mt-4 space-y-3">
                <p className="text-sm font-semibold">Opponent</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingOpponentKind("friend")}
                    className={
                      pendingOpponentKind === "friend"
                        ? "rounded border border-emerald-500 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700"
                        : "btn-secondary px-3 py-2 text-sm"
                    }
                  >
                    Choose Friend
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingOpponentKind("random")}
                    className={
                      pendingOpponentKind === "random"
                        ? "rounded border border-emerald-500 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700"
                        : "btn-secondary px-3 py-2 text-sm"
                    }
                  >
                    Random Player
                  </button>
                </div>
                {pendingOpponentKind === "friend" ? (
                  availableFriends.length === 0 ? (
                    <p className="text-sm muted-text">
                      No friends available. Add friends first or choose Random Player.
                    </p>
                  ) : (
                    <select
                      value={pendingOpponentFriendId}
                      onChange={(event) => setPendingOpponentFriendId(event.target.value)}
                      className="input-field"
                    >
                      {availableFriends.map((friend) => (
                        <option key={friend.id} value={friend.id}>
                          {friend.displayName}
                        </option>
                      ))}
                    </select>
                  )
                ) : (
                  <p className="text-sm muted-text">A random opponent will be assigned.</p>
                )}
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
                  onClick={() =>
                    void handleStartGame(
                      pendingTimeControl.value,
                      pendingOpponentKind,
                      pendingOpponentFriendId,
                    )
                  }
                >
                  {isStarting ? "Starting..." : "Start Game"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {pendingNavigationHref ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="surface-card w-full max-w-md p-5">
              <h2 className="text-lg font-semibold">Leave Active Game?</h2>
              <p className="mt-2 text-sm muted-text">
                If you proceed, you will forfeit this game and your opponent will be awarded the win.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  className="btn-secondary px-3 py-2 text-sm"
                  onClick={() => setPendingNavigationHref(null)}
                >
                  Stay
                </button>
                <button
                  type="button"
                  className="rounded border border-red-400 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={() => void handleConfirmLeaveGame()}
                  disabled={isLeavingGame}
                >
                  {isLeavingGame ? "Forfeiting..." : "Yes, forfeit and leave"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {pendingPromotion ? (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
            <div className="surface-card w-full max-w-md p-5">
              <h2 className="text-lg font-semibold">Choose a promotion piece</h2>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {PROMOTION_CHOICES.map((piece) => {
                  const pieceLabels: Record<PromotionPiece, string> = {
                    q: "Queen",
                    r: "Rook",
                    b: "Bishop",
                    n: "Knight",
                  };
                  return (
                    <button
                      key={piece}
                      type="button"
                      className="btn-primary px-3 py-2 text-sm"
                      onClick={() =>
                        applyMove(pendingPromotion.from, pendingPromotion.to, piece, true)
                      }
                    >
                      {pieceLabels[piece]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  const layoutClass =
    "grid gap-6 lg:grid-cols-[minmax(260px,760px)_minmax(420px,1fr)] xl:grid-cols-[minmax(280px,780px)_minmax(500px,1fr)]";

  return (
    <div className={layoutClass}>
      <section className="surface-card p-4 md:p-6">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Peer-to-Peer Match</h1>
            <p className="text-sm muted-text mt-1">
              Rules are fully enforced in the frontend board state.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPendingOpponentKind("friend");
                setShowSetupModal(true);
              }}
              disabled={isStarting || !canStartGame || gameInProgress}
              className="btn-primary px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isStarting ? "Starting..." : "Start New Game"}
            </button>
            {gameInProgress ? (
              <button
                type="button"
                onClick={() => void handleForfeit(false)}
                className="rounded border border-red-400 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-100"
              >
                Forfeit
              </button>
            ) : null}
          </div>
        </div>

        {!selectedFriend ? (
          <div className="surface-soft mb-4 flex items-center justify-between gap-3 p-3">
            <p className="text-sm muted-text">Pick an opponent in game setup before starting.</p>
            <Link href="/friends" className="btn-secondary px-3 py-1.5 text-sm">
              Open friends
            </Link>
          </div>
        ) : null}

        <div className="mt-2 w-full">
          <div className="mx-auto w-full max-w-[760px]">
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
        </div>
      </section>

      <aside className="space-y-4 lg:max-w-none">
        <section className="surface-card p-5">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <span>🎮</span> Session
          </h2>
          <div className="mt-4 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-medium muted-text">Host</span>
              <span className="text-sm font-semibold">{hostName}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs font-medium muted-text">Opponent</span>
              <span className="text-sm font-semibold">{selectedFriend ? selectedFriend.displayName : "Not selected"}</span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-border">
              <span className="text-xs font-medium muted-text">Current Turn</span>
              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-semibold" style={{
                backgroundColor: position.turn === "w" ? "#f0f0f0" : "#2d2a24",
                color: position.turn === "w" ? "#2d2a24" : "#f0f0f0"
              }}>
                <span>{position.turn === "w" ? "♔" : "♚"}</span>
                {position.turn === "w" ? "White" : "Black"}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-xs font-medium muted-text">Time Control</span>
              <span className="text-sm font-semibold">{activeTimeControl.label}</span>
            </div>
            {activeTimeControl.totalSeconds === null ? (
              <div className="flex justify-between items-center">
                <span className="text-xs font-medium muted-text">Clock</span>
                <span className="text-xs text-gray-500">Disabled</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between items-center">
                  <span className="text-xs font-medium muted-text">White Clock</span>
                  <span className="text-sm font-mono font-bold">{formatClock(whiteTimeLeft ?? 0)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-xs font-medium muted-text">Black Clock</span>
                  <span className="text-sm font-mono font-bold">{formatClock(blackTimeLeft ?? 0)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between items-center pt-2 border-t border-border">
              <span className="text-xs font-medium muted-text">Phase</span>
              <span className="text-sm font-semibold">{describePhase(gamePhase)}</span>
            </div>
          </div>
          {game ? (
            <p className="mt-4 pt-3 border-t border-border break-all text-xs muted-text">
              <span className="font-medium block mb-1">Game ID</span>
              {game.id}
            </p>
          ) : null}
        </section>

        <section className="surface-card p-5">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <span>📊</span> Game Status
          </h2>
          <div className="mt-4 p-3 rounded-lg bg-surface-soft border border-border">
            <p className="text-sm leading-relaxed">{statusText}</p>
          </div>
          <Link href="/friends" className="link-primary mt-4 inline-flex items-center gap-1.5 text-sm font-medium">
            <span>👥</span> Manage Friends
          </Link>
        </section>

        <section className="surface-card p-5">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <span>📝</span> Move History
          </h2>
          {moveHistory.length === 0 ? (
            <p className="mt-3 text-sm muted-text">No moves yet.</p>
          ) : (
            <ol className="mt-3 max-h-48 space-y-1.5 overflow-auto text-sm">
              {moveHistory.map((move, index) => {
                const moveNumber = Math.floor(index / 2) + 1;
                const isWhiteMove = index % 2 === 0;
                return (
                  <li key={`${move}-${index}`} className="flex items-baseline gap-2">
                    {isWhiteMove ? (
                      <span className="text-xs font-bold muted-text w-8">{moveNumber}.</span>
                    ) : (
                      <span className="text-xs font-bold muted-text w-8">...</span>
                    )}
                    <span className="font-mono font-semibold bg-surface-soft px-2 py-0.5 rounded">{move}</span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {errorMessage ? <section className="status-error p-4 text-sm font-medium">{errorMessage}</section> : null}
        {resultBanner ? (
          <section className={resultBanner.type === "win" ? "status-success p-4 text-sm font-medium" : "status-error p-4 text-sm font-medium"}>
            {resultBanner.message}
          </section>
        ) : null}
      </aside>

      {showSetupModal ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <div className="surface-card w-full max-w-xl p-5">
            <h2 className="text-lg font-semibold">Game Settings</h2>
            <p className="mt-2 text-sm muted-text">
              Choose a time control and your opponent before the game starts.
            </p>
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
            <div className="mt-4 space-y-3">
              <p className="text-sm font-semibold">Opponent</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPendingOpponentKind("friend")}
                  className={
                    pendingOpponentKind === "friend"
                      ? "rounded border border-emerald-500 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700"
                      : "btn-secondary px-3 py-2 text-sm"
                  }
                >
                  Choose Friend
                </button>
                <button
                  type="button"
                  onClick={() => setPendingOpponentKind("random")}
                  className={
                    pendingOpponentKind === "random"
                      ? "rounded border border-emerald-500 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700"
                      : "btn-secondary px-3 py-2 text-sm"
                  }
                >
                  Random Player
                </button>
              </div>
              {pendingOpponentKind === "friend" ? (
                availableFriends.length === 0 ? (
                  <p className="text-sm muted-text">
                    No friends available. Add friends first or choose Random Player.
                  </p>
                ) : (
                  <select
                    value={pendingOpponentFriendId}
                    onChange={(event) => setPendingOpponentFriendId(event.target.value)}
                    className="input-field"
                  >
                    {availableFriends.map((friend) => (
                      <option key={friend.id} value={friend.id}>
                        {friend.displayName}
                      </option>
                    ))}
                  </select>
                )
              ) : (
                <p className="text-sm muted-text">A random opponent will be assigned.</p>
              )}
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
                onClick={() =>
                  void handleStartGame(
                    pendingTimeControl.value,
                    pendingOpponentKind,
                    pendingOpponentFriendId,
                  )
                }
              >
                {isStarting ? "Starting..." : "Start Game"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {pendingNavigationHref ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="surface-card w-full max-w-md p-5">
            <h2 className="text-lg font-semibold">Leave Active Game?</h2>
            <p className="mt-2 text-sm muted-text">
              If you proceed, you will forfeit this game and your opponent will be awarded the win.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary px-3 py-2 text-sm"
                onClick={() => setPendingNavigationHref(null)}
              >
                Stay
              </button>
              <button
                type="button"
                className="rounded border border-red-400 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                onClick={() => void handleConfirmLeaveGame()}
                disabled={isLeavingGame}
              >
                {isLeavingGame ? "Forfeiting..." : "Yes, forfeit and leave"}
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

export default function PlayPage() {
  return (
    <Suspense
      fallback={
        <section className="surface-card p-6">
          <h1 className="text-xl font-semibold">Loading game board...</h1>
        </section>
      }
    >
      <PlayPageContent />
    </Suspense>
  );
}
