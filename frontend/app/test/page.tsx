"use client";

import { useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { Chessboard } from "react-chessboard";
import {
  INITIAL_FEN,
  createInitialPosition,
  getGamePhase,
  getLegalMovesFrom,
  isBoardSquare,
  positionFromFen,
  positionToFen,
  tryMove,
} from "@/lib/chess";
import type { PromotionPiece, Square } from "@/lib/chess";

const PROMOTION_CHOICES: PromotionPiece[] = ["q", "r", "b", "n"];

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected test mode error.";
}

function formatPhaseLabel(phase: ReturnType<typeof getGamePhase>): string {
  if (phase === "checkmate") {
    return "Checkmate";
  }
  if (phase === "stalemate") {
    return "Stalemate";
  }
  return "Active";
}

export default function TestModePage() {
  const [position, setPosition] = useState(() => createInitialPosition());
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const [selectedSquare, setSelectedSquare] = useState("");
  const [fromSquare, setFromSquare] = useState("");
  const [toSquare, setToSquare] = useState("");
  const [fenInput, setFenInput] = useState(INITIAL_FEN);
  const [statusMessage, setStatusMessage] = useState("Test mode ready.");
  const [errorMessage, setErrorMessage] = useState("");
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);

  const currentFen = useMemo(() => positionToFen(position), [position]);
  const boardPlacement = useMemo(() => currentFen.split(" ")[0] ?? currentFen, [currentFen]);
  const gamePhase = getGamePhase(position);

  const legalMoves = useMemo(() => {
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
    for (const moveSquare of legalMoves) {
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
  }, [legalMoves, position, selectedSquare]);

  const squareStyles = useMemo<Record<string, CSSProperties>>(() => {
    const styles: Record<string, CSSProperties> = {};
    if (isBoardSquare(selectedSquare)) {
      styles[selectedSquare] = {
        boxShadow: "inset 0 0 0 3px rgba(31, 111, 84, 0.6)",
      };
    }
    for (const moveSquare of legalMoves) {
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
  }, [captureSquares, legalMoves, selectedSquare]);

  function clearMessages() {
    setErrorMessage("");
    setStatusMessage("");
  }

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
    clearMessages();
    if (!forceApply && isPromotionMove(sourceSquare, targetSquare)) {
      setPendingPromotion({ from: sourceSquare, to: targetSquare });
      setStatusMessage("Choose a promotion piece.");
      return false;
    }

    const moveResult = tryMove(position, sourceSquare, targetSquare, promotion);
    if (!moveResult) {
      setErrorMessage(`Illegal move: ${sourceSquare} -> ${targetSquare}`);
      return false;
    }

    const next = moveResult.next;
    setPosition(next);
    setFenInput(positionToFen(next));
    setMoveHistory((current) => [...current, moveResult.move]);
    setSelectedSquare("");
    setPendingPromotion(null);
    setStatusMessage(`Applied move ${moveResult.move}`);
    return true;
  }

  function handleBoardDrop(sourceSquare: string, targetSquare: string): boolean {
    if (!isBoardSquare(sourceSquare) || !isBoardSquare(targetSquare)) {
      setErrorMessage("Invalid board coordinates.");
      return false;
    }
    return applyMove(sourceSquare, targetSquare);
  }

  function handleSquareClick(square: string) {
    if (!isBoardSquare(square)) {
      return;
    }
    if (isBoardSquare(selectedSquare) && legalMoves.includes(square)) {
      void applyMove(selectedSquare, square);
      return;
    }

    const piece = position.board[square];
    if (piece && piece.color === position.turn) {
      setSelectedSquare((current) => (current === square ? "" : square));
      setFromSquare(square);
      return;
    }
    setSelectedSquare("");
  }

  function handleApplyManualMove() {
    if (!isBoardSquare(fromSquare) || !isBoardSquare(toSquare)) {
      setErrorMessage("From/To squares must be in format like e2 and e4.");
      return;
    }
    void applyMove(fromSquare, toSquare);
  }

  function handleLoadFen() {
    clearMessages();
    try {
      const loaded = positionFromFen(fenInput);
      setPosition(loaded);
      setMoveHistory([]);
      setSelectedSquare("");
      setPendingPromotion(null);
      setStatusMessage("Loaded custom FEN successfully.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  }

  function handleResetBoard() {
    clearMessages();
    const reset = createInitialPosition();
    setPosition(reset);
    setMoveHistory([]);
    setFenInput(positionToFen(reset));
    setSelectedSquare("");
    setFromSquare("");
    setToSquare("");
    setPendingPromotion(null);
    setStatusMessage("Board reset to starting position.");
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(320px,560px)_minmax(300px,1fr)]">
      <section className="surface-card p-4 md:p-6">
        <h1 className="text-2xl font-bold">Test Mode</h1>
        <p className="mt-2 text-sm muted-text">
          Use this sandbox to test chess logic without affecting peer or broadcast flows.
        </p>

        <div className="mt-4 mx-auto w-full max-w-[560px]">
          <Chessboard
            options={{
              id: "chess-logic-test-board",
              position: boardPlacement,
              squareStyles,
              onPieceDrop: ({ sourceSquare, targetSquare }) => {
                if (!targetSquare) {
                  return false;
                }
                return handleBoardDrop(sourceSquare, targetSquare);
              },
              allowDragging: true,
              onSquareClick: ({ square }) => handleSquareClick(square),
            }}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={handleResetBoard} className="btn-secondary px-3 py-1.5 text-sm">
            Reset board
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard
                .writeText(currentFen)
                .then(() => {
                  setStatusMessage("Copied current FEN to clipboard.");
                })
                .catch(() => {
                  setErrorMessage("Unable to copy FEN to clipboard in this browser context.");
                });
            }}
            className="btn-secondary px-3 py-1.5 text-sm"
          >
            Copy current FEN
          </button>
        </div>
      </section>

      <aside className="space-y-4">
        <section className="surface-card p-5">
          <h2 className="text-base font-semibold">Logic State</h2>
          <p className="mt-2 text-sm muted-text">Turn: {position.turn === "w" ? "White" : "Black"}</p>
          <p className="mt-1 text-sm muted-text">Phase: {formatPhaseLabel(gamePhase)}</p>
          <p className="mt-1 text-sm muted-text">Selected: {selectedSquare || "None"}</p>
          <p className="mt-2 text-sm muted-text">Legal moves from selected square:</p>
          <p className="mt-1 text-sm">{legalMoves.length > 0 ? legalMoves.join(", ") : "None"}</p>
        </section>

        <section className="surface-card p-5">
          <h2 className="text-base font-semibold">Manual Move Test</h2>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <input
              type="text"
              value={fromSquare}
              onChange={(event) => setFromSquare(event.target.value.trim().toLowerCase())}
              placeholder="from (e2)"
              className="input-field"
            />
            <input
              type="text"
              value={toSquare}
              onChange={(event) => setToSquare(event.target.value.trim().toLowerCase())}
              placeholder="to (e4)"
              className="input-field"
            />
          </div>
          <button type="button" onClick={handleApplyManualMove} className="btn-primary mt-3 w-full px-3 py-2 text-sm">
            Apply manual move
          </button>
        </section>

        <section className="surface-card p-5">
          <h2 className="text-base font-semibold">FEN Test</h2>
          <textarea
            value={fenInput}
            onChange={(event) => setFenInput(event.target.value)}
            className="input-field mt-3 min-h-24"
          />
          <button type="button" onClick={handleLoadFen} className="btn-primary mt-3 w-full px-3 py-2 text-sm">
            Load FEN into board
          </button>
          <p className="mt-2 break-all text-xs muted-text">Current FEN: {currentFen}</p>
        </section>

        <section className="surface-card p-5">
          <h2 className="text-base font-semibold">Move History</h2>
          {moveHistory.length === 0 ? (
            <p className="mt-2 text-sm muted-text">No moves applied yet.</p>
          ) : (
            <ol className="mt-2 max-h-44 space-y-1 overflow-auto text-sm">
              {moveHistory.map((move, index) => (
                <li key={`${move}-${index}`}>
                  {index + 1}. {move}
                </li>
              ))}
            </ol>
          )}
        </section>

        {statusMessage ? <section className="status-success p-3 text-sm">{statusMessage}</section> : null}
        {errorMessage ? <section className="status-error p-3 text-sm">{errorMessage}</section> : null}
      </aside>

      {pendingPromotion ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <div className="surface-card w-full max-w-sm p-5">
            <h2 className="text-lg font-semibold">Choose Promotion Piece</h2>
            <p className="mt-2 text-sm muted-text">Choose Queen, Rook, Bishop, or Knight.</p>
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
