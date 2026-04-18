export type Color = "w" | "b";
export type PieceKind = "p" | "n" | "b" | "r" | "q" | "k";
type File = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h";
type Rank = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8";
export type Square = `${File}${Rank}`;
export type PromotionPiece = "q" | "r" | "b" | "n";
export type GamePhase = "active" | "checkmate" | "stalemate";

interface Piece {
  color: Color;
  kind: PieceKind;
}

type Board = Partial<Record<Square, Piece>>;

interface CastlingRights {
  w: { k: boolean; q: boolean };
  b: { k: boolean; q: boolean };
}

export interface ChessPosition {
  board: Board;
  turn: Color;
  castling: CastlingRights;
  enPassant: Square | null;
  halfmoveClock: number;
  fullmoveNumber: number;
}

export interface MoveResult {
  next: ChessPosition;
  move: string;
}

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const RANKS = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;
const KING_SIDE = "k";
const QUEEN_SIDE = "q";
const WHITE_KING_ROOK_START = "h1";
const WHITE_QUEEN_ROOK_START = "a1";
const BLACK_KING_ROOK_START = "h8";
const BLACK_QUEEN_ROOK_START = "a8";
const WHITE_KING_CASTLE_TARGET = "g1";
const WHITE_QUEEN_CASTLE_TARGET = "c1";
const BLACK_KING_CASTLE_TARGET = "g8";
const BLACK_QUEEN_CASTLE_TARGET = "c8";
const DEFAULT_PROMOTION: PromotionPiece = "q";
const INITIAL_CASTLING_RIGHTS: CastlingRights = {
  w: { k: true, q: true },
  b: { k: true, q: true },
};

export const INITIAL_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const ALL_SQUARES: Square[] = RANKS.flatMap((rank) =>
  FILES.map((file) => `${file}${rank}` as Square),
);

function oppositeColor(color: Color): Color {
  return color === "w" ? "b" : "w";
}

function isSquare(value: string): value is Square {
  return /^[a-h][1-8]$/.test(value);
}

function toIndex(square: Square): { file: number; rank: number } {
  return {
    file: square.charCodeAt(0) - 97,
    rank: Number.parseInt(square[1], 10) - 1,
  };
}

function toSquare(fileIndex: number, rankIndex: number): Square | null {
  if (fileIndex < 0 || fileIndex > 7 || rankIndex < 0 || rankIndex > 7) {
    return null;
  }

  return `${FILES[fileIndex]}${RANKS[rankIndex]}` as Square;
}

function cloneCastling(castling: CastlingRights): CastlingRights {
  return {
    w: { ...castling.w },
    b: { ...castling.b },
  };
}

function clonePosition(position: ChessPosition): ChessPosition {
  return {
    board: { ...position.board },
    turn: position.turn,
    castling: cloneCastling(position.castling),
    enPassant: position.enPassant,
    halfmoveClock: position.halfmoveClock,
    fullmoveNumber: position.fullmoveNumber,
  };
}

function getPiece(position: ChessPosition, square: Square): Piece | undefined {
  return position.board[square];
}

function findKingSquare(position: ChessPosition, color: Color): Square | null {
  for (const square of ALL_SQUARES) {
    const piece = getPiece(position, square);
    if (piece?.color === color && piece.kind === "k") {
      return square;
    }
  }
  return null;
}

function canCastle(
  position: ChessPosition,
  color: Color,
  side: "k" | "q",
): boolean {
  const rankIndex = color === "w" ? 0 : 7;
  const kingSquare = toSquare(4, rankIndex);
  if (kingSquare === null) {
    return false;
  }

  const king = getPiece(position, kingSquare);
  if (!king || king.color !== color || king.kind !== "k") {
    return false;
  }

  if (!position.castling[color][side]) {
    return false;
  }

  if (isInCheck(position, color)) {
    return false;
  }

  const rookFile = side === KING_SIDE ? 7 : 0;
  const rookSquare = toSquare(rookFile, rankIndex);
  if (rookSquare === null) {
    return false;
  }

  const rook = getPiece(position, rookSquare);
  if (!rook || rook.color !== color || rook.kind !== "r") {
    return false;
  }

  const emptyFiles =
    side === KING_SIDE ? [5, 6] : [1, 2, 3];
  for (const file of emptyFiles) {
    const square = toSquare(file, rankIndex);
    if (square === null || getPiece(position, square)) {
      return false;
    }
  }

  const throughFiles = side === KING_SIDE ? [5, 6] : [3, 2];
  for (const file of throughFiles) {
    const square = toSquare(file, rankIndex);
    if (
      square === null ||
      isSquareAttacked(position, square, oppositeColor(color))
    ) {
      return false;
    }
  }

  return true;
}

function addSlidingMoves(
  position: ChessPosition,
  from: Square,
  piece: Piece,
  deltas: Array<{ file: number; rank: number }>,
  moves: Square[],
  forAttack: boolean,
): void {
  const { file, rank } = toIndex(from);

  for (const delta of deltas) {
    let fileIndex = file + delta.file;
    let rankIndex = rank + delta.rank;

    while (true) {
      const target = toSquare(fileIndex, rankIndex);
      if (target === null) {
        break;
      }

      const targetPiece = getPiece(position, target);
      if (forAttack) {
        moves.push(target);
        if (targetPiece) {
          break;
        }
      } else if (!targetPiece) {
        moves.push(target);
      } else {
        if (targetPiece.color !== piece.color) {
          moves.push(target);
        }
        break;
      }

      fileIndex += delta.file;
      rankIndex += delta.rank;
    }
  }
}

function generatePseudoMoves(
  position: ChessPosition,
  from: Square,
  forAttack = false,
): Square[] {
  const piece = getPiece(position, from);
  if (!piece) {
    return [];
  }

  const { file, rank } = toIndex(from);
  const moves: Square[] = [];

  if (piece.kind === "p") {
    const direction = piece.color === "w" ? 1 : -1;
    const startRank = piece.color === "w" ? 1 : 6;

    const captureLeft = toSquare(file - 1, rank + direction);
    const captureRight = toSquare(file + 1, rank + direction);

    if (captureLeft) {
      if (forAttack) {
        moves.push(captureLeft);
      } else {
        const targetPiece = getPiece(position, captureLeft);
        if (
          (targetPiece && targetPiece.color !== piece.color) ||
          position.enPassant === captureLeft
        ) {
          moves.push(captureLeft);
        }
      }
    }

    if (captureRight) {
      if (forAttack) {
        moves.push(captureRight);
      } else {
        const targetPiece = getPiece(position, captureRight);
        if (
          (targetPiece && targetPiece.color !== piece.color) ||
          position.enPassant === captureRight
        ) {
          moves.push(captureRight);
        }
      }
    }

    if (forAttack) {
      return moves;
    }

    const oneStep = toSquare(file, rank + direction);
    if (oneStep && !getPiece(position, oneStep)) {
      moves.push(oneStep);

      if (rank === startRank) {
        const twoStep = toSquare(file, rank + direction * 2);
        if (twoStep && !getPiece(position, twoStep)) {
          moves.push(twoStep);
        }
      }
    }

    return moves;
  }

  if (piece.kind === "n") {
    const jumps = [
      { file: 1, rank: 2 },
      { file: 2, rank: 1 },
      { file: 2, rank: -1 },
      { file: 1, rank: -2 },
      { file: -1, rank: -2 },
      { file: -2, rank: -1 },
      { file: -2, rank: 1 },
      { file: -1, rank: 2 },
    ];

    for (const jump of jumps) {
      const target = toSquare(file + jump.file, rank + jump.rank);
      if (!target) {
        continue;
      }
      if (forAttack) {
        moves.push(target);
        continue;
      }
      const targetPiece = getPiece(position, target);
      if (!targetPiece || targetPiece.color !== piece.color) {
        moves.push(target);
      }
    }

    return moves;
  }

  if (piece.kind === "b" || piece.kind === "r" || piece.kind === "q") {
    const bishopDeltas = [
      { file: 1, rank: 1 },
      { file: 1, rank: -1 },
      { file: -1, rank: 1 },
      { file: -1, rank: -1 },
    ];
    const rookDeltas = [
      { file: 1, rank: 0 },
      { file: -1, rank: 0 },
      { file: 0, rank: 1 },
      { file: 0, rank: -1 },
    ];

    const deltas =
      piece.kind === "b"
        ? bishopDeltas
        : piece.kind === "r"
          ? rookDeltas
          : [...bishopDeltas, ...rookDeltas];

    addSlidingMoves(position, from, piece, deltas, moves, forAttack);
    return moves;
  }

  const kingOffsets = [
    { file: 1, rank: 1 },
    { file: 1, rank: 0 },
    { file: 1, rank: -1 },
    { file: 0, rank: 1 },
    { file: 0, rank: -1 },
    { file: -1, rank: 1 },
    { file: -1, rank: 0 },
    { file: -1, rank: -1 },
  ];

  for (const offset of kingOffsets) {
    const target = toSquare(file + offset.file, rank + offset.rank);
    if (!target) {
      continue;
    }

    if (forAttack) {
      moves.push(target);
      continue;
    }

    const targetPiece = getPiece(position, target);
    if (!targetPiece || targetPiece.color !== piece.color) {
      moves.push(target);
    }
  }

  if (!forAttack) {
    if (canCastle(position, piece.color, KING_SIDE)) {
      moves.push(piece.color === "w" ? WHITE_KING_CASTLE_TARGET : BLACK_KING_CASTLE_TARGET);
    }
    if (canCastle(position, piece.color, QUEEN_SIDE)) {
      moves.push(
        piece.color === "w" ? WHITE_QUEEN_CASTLE_TARGET : BLACK_QUEEN_CASTLE_TARGET,
      );
    }
  }

  return moves;
}

function isSquareAttacked(
  position: ChessPosition,
  target: Square,
  byColor: Color,
): boolean {
  for (const square of ALL_SQUARES) {
    const piece = getPiece(position, square);
    if (!piece || piece.color !== byColor) {
      continue;
    }

    const attacks = generatePseudoMoves(position, square, true);
    if (attacks.includes(target)) {
      return true;
    }
  }
  return false;
}

function isInCheck(position: ChessPosition, color: Color): boolean {
  const kingSquare = findKingSquare(position, color);
  if (!kingSquare) {
    return false;
  }
  return isSquareAttacked(position, kingSquare, oppositeColor(color));
}

function applyPseudoMove(
  position: ChessPosition,
  from: Square,
  to: Square,
  promotion: PromotionPiece,
): ChessPosition | null {
  const piece = getPiece(position, from);
  if (!piece) {
    return null;
  }

  const next = clonePosition(position);
  const source = next.board[from];
  if (!source) {
    return null;
  }

  const sourceIndex = toIndex(from);
  const targetIndex = toIndex(to);
  let isCapture = Boolean(next.board[to]);

  delete next.board[from];

  if (
    source.kind === "p" &&
    position.enPassant === to &&
    !next.board[to] &&
    sourceIndex.file !== targetIndex.file
  ) {
    const capturedRankOffset = source.color === "w" ? -1 : 1;
    const capturedSquare = toSquare(targetIndex.file, targetIndex.rank + capturedRankOffset);
    if (capturedSquare) {
      const capturedPawn = next.board[capturedSquare];
      if (capturedPawn?.kind === "p" && capturedPawn.color !== source.color) {
        delete next.board[capturedSquare];
        isCapture = true;
      }
    }
  }

  if (source.kind === "k" && Math.abs(sourceIndex.file - targetIndex.file) === 2) {
    const isKingSideCastle = targetIndex.file > sourceIndex.file;
    const rankIndex = source.color === "w" ? 0 : 7;
    const rookFrom = toSquare(isKingSideCastle ? 7 : 0, rankIndex);
    const rookTo = toSquare(isKingSideCastle ? 5 : 3, rankIndex);
    if (rookFrom && rookTo) {
      const rook = next.board[rookFrom];
      if (!rook || rook.kind !== "r" || rook.color !== source.color) {
        return null;
      }
      delete next.board[rookFrom];
      next.board[rookTo] = rook;
    }
  }

  const isPawnPromotion =
    source.kind === "p" && (to.endsWith("8") || to.endsWith("1"));
  next.board[to] = {
    color: source.color,
    kind: isPawnPromotion ? promotion : source.kind,
  };

  if (source.kind === "k") {
    next.castling[source.color].k = false;
    next.castling[source.color].q = false;
  }

  if (source.kind === "r") {
    if (from === WHITE_KING_ROOK_START) {
      next.castling.w.k = false;
    } else if (from === WHITE_QUEEN_ROOK_START) {
      next.castling.w.q = false;
    } else if (from === BLACK_KING_ROOK_START) {
      next.castling.b.k = false;
    } else if (from === BLACK_QUEEN_ROOK_START) {
      next.castling.b.q = false;
    }
  }

  if (position.board[to]?.kind === "r") {
    if (to === WHITE_KING_ROOK_START) {
      next.castling.w.k = false;
    } else if (to === WHITE_QUEEN_ROOK_START) {
      next.castling.w.q = false;
    } else if (to === BLACK_KING_ROOK_START) {
      next.castling.b.k = false;
    } else if (to === BLACK_QUEEN_ROOK_START) {
      next.castling.b.q = false;
    }
  }

  next.enPassant = null;
  if (source.kind === "p" && Math.abs(sourceIndex.rank - targetIndex.rank) === 2) {
    const direction = source.color === "w" ? 1 : -1;
    next.enPassant = toSquare(sourceIndex.file, sourceIndex.rank + direction);
  }

  next.halfmoveClock =
    source.kind === "p" || isCapture ? 0 : position.halfmoveClock + 1;
  next.fullmoveNumber =
    source.color === "b" ? position.fullmoveNumber + 1 : position.fullmoveNumber;
  next.turn = oppositeColor(source.color);

  return next;
}

function generateLegalMoves(position: ChessPosition, from: Square): Square[] {
  const piece = getPiece(position, from);
  if (!piece || piece.color !== position.turn) {
    return [];
  }

  const pseudoMoves = generatePseudoMoves(position, from, false);
  const legalMoves: Square[] = [];

  for (const target of pseudoMoves) {
    const candidate = applyPseudoMove(position, from, target, DEFAULT_PROMOTION);
    if (!candidate) {
      continue;
    }
    if (!isInCheck(candidate, piece.color)) {
      legalMoves.push(target);
    }
  }

  return legalMoves;
}

function hasLegalMoves(position: ChessPosition, color: Color): boolean {
  const probePosition =
    position.turn === color ? position : { ...position, turn: color };

  for (const square of ALL_SQUARES) {
    const piece = getPiece(probePosition, square);
    if (!piece || piece.color !== color) {
      continue;
    }

    const legalMoves = generateLegalMoves(probePosition, square);
    if (legalMoves.length > 0) {
      return true;
    }
  }

  return false;
}

export function createInitialPosition(): ChessPosition {
  return positionFromFen(INITIAL_FEN);
}

export function positionFromFen(fen: string): ChessPosition {
  const [placement, activeColor, castlingText, enPassantText, halfmoveText, fullmoveText] =
    fen.trim().split(/\s+/);

  if (
    !placement ||
    !activeColor ||
    !castlingText ||
    !enPassantText ||
    !halfmoveText ||
    !fullmoveText
  ) {
    throw new Error(`Invalid FEN string: ${fen}`);
  }

  const board: Board = {};
  const ranks = placement.split("/");
  if (ranks.length !== 8) {
    throw new Error(`Invalid FEN rank count: ${fen}`);
  }

  for (let fenRankIndex = 0; fenRankIndex < ranks.length; fenRankIndex += 1) {
    const rankText = ranks[fenRankIndex];
    let fileIndex = 0;

    for (const character of rankText) {
      if (/[1-8]/.test(character)) {
        fileIndex += Number.parseInt(character, 10);
        continue;
      }

      const square = toSquare(fileIndex, 7 - fenRankIndex);
      if (!square) {
        throw new Error(`Invalid square while parsing FEN: ${fen}`);
      }

      const kind = character.toLowerCase() as PieceKind;
      const color: Color = character === kind ? "b" : "w";
      board[square] = { color, kind };
      fileIndex += 1;
    }

    if (fileIndex !== 8) {
      throw new Error(`Invalid FEN file count in rank: ${fen}`);
    }
  }

  const turn = activeColor === "w" ? "w" : activeColor === "b" ? "b" : null;
  if (!turn) {
    throw new Error(`Invalid active color in FEN: ${fen}`);
  }

  const castling: CastlingRights = cloneCastling(INITIAL_CASTLING_RIGHTS);
  castling.w.k = castlingText.includes("K");
  castling.w.q = castlingText.includes("Q");
  castling.b.k = castlingText.includes("k");
  castling.b.q = castlingText.includes("q");

  const enPassant =
    enPassantText === "-"
      ? null
      : isSquare(enPassantText)
        ? enPassantText
        : null;
  if (enPassantText !== "-" && enPassant === null) {
    throw new Error(`Invalid en passant square in FEN: ${fen}`);
  }

  const halfmoveClock = Number.parseInt(halfmoveText, 10);
  const fullmoveNumber = Number.parseInt(fullmoveText, 10);
  if (Number.isNaN(halfmoveClock) || Number.isNaN(fullmoveNumber)) {
    throw new Error(`Invalid move clocks in FEN: ${fen}`);
  }

  return {
    board,
    turn,
    castling,
    enPassant,
    halfmoveClock,
    fullmoveNumber,
  };
}

export function positionToFen(position: ChessPosition): string {
  const rankStrings: string[] = [];

  for (let rankIndex = 7; rankIndex >= 0; rankIndex -= 1) {
    let rankText = "";
    let emptyCount = 0;

    for (let fileIndex = 0; fileIndex < 8; fileIndex += 1) {
      const square = toSquare(fileIndex, rankIndex);
      if (!square) {
        continue;
      }

      const piece = getPiece(position, square);
      if (!piece) {
        emptyCount += 1;
        continue;
      }

      if (emptyCount > 0) {
        rankText += String(emptyCount);
        emptyCount = 0;
      }

      rankText += piece.color === "w" ? piece.kind.toUpperCase() : piece.kind;
    }

    if (emptyCount > 0) {
      rankText += String(emptyCount);
    }
    rankStrings.push(rankText);
  }

  const castling =
    `${position.castling.w.k ? "K" : ""}${position.castling.w.q ? "Q" : ""}${position.castling.b.k ? "k" : ""}${position.castling.b.q ? "q" : ""}` ||
    "-";

  const enPassant = position.enPassant ?? "-";
  return `${rankStrings.join("/")} ${position.turn} ${castling} ${enPassant} ${position.halfmoveClock} ${position.fullmoveNumber}`;
}

export function tryMove(
  position: ChessPosition,
  from: Square,
  to: Square,
  promotion: PromotionPiece = DEFAULT_PROMOTION,
): MoveResult | null {
  const piece = getPiece(position, from);
  if (!piece || piece.color !== position.turn) {
    return null;
  }

  const legalMoves = generateLegalMoves(position, from);
  if (!legalMoves.includes(to)) {
    return null;
  }

  const next = applyPseudoMove(position, from, to, promotion);
  if (!next || isInCheck(next, piece.color)) {
    return null;
  }

  const targetPiece = getPiece(position, to);
  const isEnPassantCapture =
    piece.kind === "p" && position.enPassant === to && from[0] !== to[0] && !targetPiece;
  const isCapture = Boolean(targetPiece) || isEnPassantCapture;
  const promotionSuffix =
    piece.kind === "p" && (to.endsWith("8") || to.endsWith("1"))
      ? `=${promotion.toUpperCase()}`
      : "";
  const move = `${from}${isCapture ? "x" : "-"}${to}${promotionSuffix}`;

  return { next, move };
}

export function getLegalMovesFrom(position: ChessPosition, from: Square): Square[] {
  return generateLegalMoves(position, from);
}

export function getGamePhase(position: ChessPosition): GamePhase {
  if (hasLegalMoves(position, position.turn)) {
    return "active";
  }
  return isInCheck(position, position.turn) ? "checkmate" : "stalemate";
}

export function isBoardSquare(value: string): value is Square {
  return isSquare(value);
}
