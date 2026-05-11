import {
  INITIAL_FEN,
  createInitialPosition,
  positionToFen,
  tryMove,
} from "@/lib/chess";
import { AUTH_COOKIE_NAME } from "@/lib/auth-cookie";
import type { Color } from "@/lib/chess";

export type GameMode = "peer" | "broadcast";
export type GameStatus = "active" | "finished";

interface StoredUser {
  id: string;
  username: string;
  email: string;
  password: string;
}

interface StoredSession {
  userId: string | null;
}

export interface UserProfile {
  id: string;
  username: string;
  email: string;
}

export interface ChessGameRecord {
  id: string;
  title: string;
  mode: GameMode;
  status: GameStatus;
  hostUserId: string | null;
  hostName: string;
  peerFriendId: string | null;
  peerFriendName: string | null;
  fen: string;
  turn: Color;
  moveHistory: string[];
  viewerCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FriendProfile {
  id: string;
  displayName: string;
  online: boolean;
  lastActiveAt: string;
}

export interface SignUpInput {
  username: string;
  email: string;
  password: string;
}

export interface LoginInput {
  identifier: string;
  password: string;
}

export interface CreateGameInput {
  mode: GameMode;
  title?: string;
  hostName: string;
  hostUserId?: string | null;
  peerFriendId?: string | null;
  peerFriendName?: string | null;
}

export interface UpdateGameInput {
  gameId: string;
  fen: string;
  turn: Color;
  moveHistory: string[];
  status: GameStatus;
}

const STORAGE_KEYS = {
  users: "chess-frontend-users",
  session: "chess-frontend-session",
  games: "chess-frontend-games",
  friends: "chess-frontend-friends",
} as const;

function rustProxyPath(path: string): string {
  if (!path.startsWith("/")) {
    return `/api/rust/${path}`;
  }
  return `/api/rust${path}`;
}

function errorMessageFromPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const error = record.error;
  if (typeof error === "string" && error.trim()) {
    return error;
  }

  const message = record.message;
  if (typeof message === "string" && message.trim()) {
    return message;
  }

  return null;
}

async function rustJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const response = await fetch(rustProxyPath(path), {
    ...init,
    headers,
  });

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    const message =
      errorMessageFromPayload(payload) ??
      (typeof payload === "string" && payload.trim() ? payload : null) ??
      `Rust API error (${response.status})`;
    throw new Error(message);
  }

  return payload as T;
}

async function rustJsonOptional<T>(path: string): Promise<T | null> {
  const response = await fetch(rustProxyPath(path));
  if (response.status === 404) {
    return null;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : await response.text().catch(() => null);

  if (!response.ok) {
    const message =
      errorMessageFromPayload(payload) ??
      (typeof payload === "string" && payload.trim() ? payload : null) ??
      `Rust API error (${response.status})`;
    throw new Error(message);
  }

  return payload as T;
}

function isBrowserStorageAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function cloneData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function readStorage<T>(key: string, fallback: T): T {
  if (!isBrowserStorageAvailable()) {
    return cloneData(fallback);
  }

  const raw = window.localStorage.getItem(key);
  if (raw === null) {
    const clonedFallback = cloneData(fallback);
    window.localStorage.setItem(key, JSON.stringify(clonedFallback));
    return clonedFallback;
  }

  return JSON.parse(raw) as T;
}

function writeStorage<T>(key: string, value: T): void {
  if (!isBrowserStorageAvailable()) {
    return;
  }
  window.localStorage.setItem(key, JSON.stringify(value));
}

function writeAuthCookie(isAuthenticated: boolean): void {
  if (typeof document === "undefined") {
    return;
  }
  if (isAuthenticated) {
    document.cookie = `${AUTH_COOKIE_NAME}=1; Path=/; Max-Age=2592000; SameSite=Lax`;
    return;
  }
  document.cookie = `${AUTH_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
}

function toUserProfile(user: StoredUser): UserProfile {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
  };
}

function createId(prefix: string): string {
  const randomPart =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${randomPart}`;
}

function getNowIso(): string {
  return new Date().toISOString();
}

function createSeedBroadcastGames(): ChessGameRecord[] {
  const now = getNowIso();
  const opening = createInitialPosition();
  const firstMove = tryMove(opening, "e2", "e4");
  const secondMove = firstMove
    ? tryMove(firstMove.next, "e7", "e5")
    : null;
  const seededFen = secondMove ? positionToFen(secondMove.next) : INITIAL_FEN;
  const seededTurn: Color = secondMove ? secondMove.next.turn : "w";
  const seededHistory =
    firstMove && secondMove ? [firstMove.move, secondMove.move] : [];

  return [
    {
      id: "broadcast-demo-opening",
      title: "Demo Broadcast: Opening Ideas",
      mode: "broadcast",
      status: "active",
      hostUserId: null,
      hostName: "ChessClubBot",
      peerFriendId: null,
      peerFriendName: null,
      fen: seededFen,
      turn: seededTurn,
      moveHistory: seededHistory,
      viewerCount: 3,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "broadcast-demo-fresh",
      title: "Demo Broadcast: New Match",
      mode: "broadcast",
      status: "active",
      hostUserId: null,
      hostName: "CampusStream",
      peerFriendId: null,
      peerFriendName: null,
      fen: INITIAL_FEN,
      turn: "w",
      moveHistory: [],
      viewerCount: 1,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function createSeedFriends(): FriendProfile[] {
  const now = getNowIso();
  return [
    {
      id: "friend-ava",
      displayName: "Ava",
      online: true,
      lastActiveAt: now,
    },
    {
      id: "friend-nora",
      displayName: "Nora",
      online: false,
      lastActiveAt: now,
    },
    {
      id: "friend-ethan",
      displayName: "Ethan",
      online: true,
      lastActiveAt: now,
    },
  ];
}

function ensureSeedData(): void {
  if (!isBrowserStorageAvailable()) {
    return;
  }

  const users = readStorage<StoredUser[]>(STORAGE_KEYS.users, []);
  writeStorage(STORAGE_KEYS.users, users);

  const session = readStorage<StoredSession>(STORAGE_KEYS.session, { userId: null });
  writeStorage(STORAGE_KEYS.session, session);

  const games = readStorage<ChessGameRecord[]>(STORAGE_KEYS.games, []);
  if (games.length === 0) {
    writeStorage(STORAGE_KEYS.games, createSeedBroadcastGames());
  } else {
    writeStorage(STORAGE_KEYS.games, games);
  }

  const friends = readStorage<FriendProfile[]>(STORAGE_KEYS.friends, []);
  if (friends.length === 0) {
    writeStorage(STORAGE_KEYS.friends, createSeedFriends());
  } else {
    writeStorage(STORAGE_KEYS.friends, friends);
  }
}

function normalizeIdentity(value: string): string {
  return value.trim().toLowerCase();
}

// TODO: Replace localStorage with Rust backend auth registration API.
export async function signUpUser(input: SignUpInput): Promise<UserProfile> {
  ensureSeedData();

  const username = input.username.trim();
  const email = normalizeIdentity(input.email);
  const password = input.password;

  if (!username || !email || !password) {
    throw new Error("All sign-up fields are required.");
  }

  const users = readStorage<StoredUser[]>(STORAGE_KEYS.users, []);
  const usernameTaken = users.some(
    (user) => normalizeIdentity(user.username) === normalizeIdentity(username),
  );
  if (usernameTaken) {
    throw new Error("That username is already in use.");
  }

  const emailTaken = users.some((user) => normalizeIdentity(user.email) === email);
  if (emailTaken) {
    throw new Error("That email is already in use.");
  }

  const newUser: StoredUser = {
    id: createId("user"),
    username,
    email,
    password,
  };

  users.push(newUser);
  writeStorage(STORAGE_KEYS.users, users);
  writeStorage(STORAGE_KEYS.session, { userId: newUser.id });
  writeAuthCookie(true);
  return toUserProfile(newUser);
}

// TODO: Replace localStorage with Rust backend auth login API.
export async function loginUser(input: LoginInput): Promise<UserProfile> {
  ensureSeedData();

  const identity = normalizeIdentity(input.identifier);
  const users = readStorage<StoredUser[]>(STORAGE_KEYS.users, []);
  const user = users.find(
    (candidate) =>
      normalizeIdentity(candidate.email) === identity ||
      normalizeIdentity(candidate.username) === identity,
  );

  if (!user || user.password !== input.password) {
    throw new Error("Invalid username/email or password.");
  }

  writeStorage(STORAGE_KEYS.session, { userId: user.id });
  writeAuthCookie(true);
  return toUserProfile(user);
}

// TODO: Replace localStorage with Rust backend session lookup API.
export async function getSessionUser(): Promise<UserProfile | null> {
  ensureSeedData();

  const session = readStorage<StoredSession>(STORAGE_KEYS.session, { userId: null });
  if (!session.userId) {
    writeAuthCookie(false);
    return null;
  }

  const users = readStorage<StoredUser[]>(STORAGE_KEYS.users, []);
  const user = users.find((candidate) => candidate.id === session.userId);
  if (!user) {
    writeStorage(STORAGE_KEYS.session, { userId: null });
    writeAuthCookie(false);
    return null;
  }
  writeAuthCookie(true);
  return toUserProfile(user);
}

// TODO: Replace localStorage with Rust backend session/logout API.
export async function logoutUser(): Promise<void> {
  ensureSeedData();
  writeStorage(STORAGE_KEYS.session, { userId: null });
  writeAuthCookie(false);
}

// Wired to Rust backend via Next.js proxy: POST /api/games then PATCH /api/games/:id
// to ensure a valid FEN is stored (backend currently initializes games with non-standard FEN).
export async function createGame(input: CreateGameInput): Promise<ChessGameRecord> {
  const hostName = input.hostName.trim() || "Guest";

  const created = await rustJson<ChessGameRecord>("/api/games", {
    method: "POST",
    body: JSON.stringify({
      mode: input.mode,
      title: input.title,
      hostName,
      hostUserId: input.hostUserId ?? undefined,
      peerFriendId: input.peerFriendId ?? undefined,
      peerFriendName: input.peerFriendName ?? undefined,
    }),
  });

  // Normalize to a real FEN so react-chessboard can render the position.
  return rustJson<ChessGameRecord>(`/api/games/${encodeURIComponent(created.id)}`, {
    method: "PATCH",
    body: JSON.stringify({
      fen: INITIAL_FEN,
      turn: "w",
      moveHistory: [],
      status: "active",
    }),
  });
}

// TODO: Replace localStorage with Rust backend friends-list API.
export async function listFriends(): Promise<FriendProfile[]> {
  ensureSeedData();

  const friends = readStorage<FriendProfile[]>(STORAGE_KEYS.friends, []);
  return friends.sort((a, b) => {
    if (a.online !== b.online) {
      return a.online ? -1 : 1;
    }
    return a.displayName.localeCompare(b.displayName);
  });
}

// TODO: Replace localStorage with Rust backend friend lookup API.
export async function getFriendById(friendId: string): Promise<FriendProfile | null> {
  ensureSeedData();

  const friends = readStorage<FriendProfile[]>(STORAGE_KEYS.friends, []);
  return friends.find((friend) => friend.id === friendId) ?? null;
}

// TODO: Replace localStorage with Rust backend add-friend API.
export async function addFriend(displayName: string): Promise<FriendProfile> {
  ensureSeedData();

  const normalized = displayName.trim();
  if (!normalized) {
    throw new Error("Friend name cannot be empty.");
  }

  // Get current user to prevent adding yourself
  const currentUser = await getSessionUser();
  if (currentUser && normalizeIdentity(currentUser.username) === normalizeIdentity(normalized)) {
    throw new Error("You cannot add yourself as a friend.");
  }

  const friends = readStorage<FriendProfile[]>(STORAGE_KEYS.friends, []);
  const duplicate = friends.find(
    (friend) => normalizeIdentity(friend.displayName) === normalizeIdentity(normalized),
  );
  if (duplicate) {
    throw new Error("That friend already exists in your list.");
  }

  const users = readStorage<StoredUser[]>(STORAGE_KEYS.users, []);
  const existingUser = users.find(
    (user) => normalizeIdentity(user.username) === normalizeIdentity(normalized),
  );
  if (!existingUser) {
    throw new Error("No registered user exists with that username.");
  }

  const newFriend: FriendProfile = {
    id: createId("friend"),
    displayName: normalized,
    online: true,
    lastActiveAt: getNowIso(),
  };

  friends.push(newFriend);
  writeStorage(STORAGE_KEYS.friends, friends);
  return newFriend;
}

// TODO: Replace localStorage with Rust backend remove-friend API.
export async function removeFriend(friendId: string): Promise<void> {
  ensureSeedData();
  const friends = readStorage<FriendProfile[]>(STORAGE_KEYS.friends, []);
  const nextFriends = friends.filter((friend) => friend.id !== friendId);
  if (nextFriends.length === friends.length) {
    throw new Error("Friend not found.");
  }
  writeStorage(STORAGE_KEYS.friends, nextFriends);
}

// TODO: Replace localStorage with Rust backend profile update API.
export async function updateSessionUsername(nextUsername: string): Promise<UserProfile> {
  ensureSeedData();
  const session = readStorage<StoredSession>(STORAGE_KEYS.session, { userId: null });
  if (!session.userId) {
    throw new Error("You must be logged in to update your profile.");
  }

  const username = nextUsername.trim();
  if (!username) {
    throw new Error("Username cannot be empty.");
  }

  const users = readStorage<StoredUser[]>(STORAGE_KEYS.users, []);
  const index = users.findIndex((candidate) => candidate.id === session.userId);
  if (index < 0) {
    writeStorage(STORAGE_KEYS.session, { userId: null });
    writeAuthCookie(false);
    throw new Error("Session is invalid. Please log in again.");
  }

  const duplicate = users.some(
    (candidate, candidateIndex) =>
      candidateIndex !== index &&
      normalizeIdentity(candidate.username) === normalizeIdentity(username),
  );
  if (duplicate) {
    throw new Error("That username is already in use.");
  }

  const updatedUser: StoredUser = {
    ...users[index],
    username,
  };
  users[index] = updatedUser;
  writeStorage(STORAGE_KEYS.users, users);
  writeStorage(STORAGE_KEYS.session, { userId: updatedUser.id });
  writeAuthCookie(true);
  return toUserProfile(updatedUser);
}

// Wired to Rust backend via Next.js proxy: GET /api/games/broadcast
export async function listBroadcastGames(): Promise<ChessGameRecord[]> {
  const games = await rustJson<ChessGameRecord[]>("/api/games/broadcast");
  return games.map((game) =>
    game.fen.includes("/") ? game : { ...game, fen: INITIAL_FEN },
  );
}

// Wired to Rust backend via Next.js proxy: GET /api/games/:id
export async function getGameById(gameId: string): Promise<ChessGameRecord | null> {
  const game = await rustJsonOptional<ChessGameRecord>(
    `/api/games/${encodeURIComponent(gameId)}`,
  );
  if (!game) {
    return null;
  }

  // Backend may return non-standard FEN strings (e.g., "startpos").
  // For rendering, fall back to the standard initial FEN if needed.
  if (!game.fen.includes("/")) {
    return { ...game, fen: INITIAL_FEN };
  }

  return game;
}

// Wired to Rust backend via Next.js proxy: PATCH /api/games/:id
// This persists the frontend-computed FEN/turn/history.
export async function updateGameState(input: UpdateGameInput): Promise<ChessGameRecord> {
  return rustJson<ChessGameRecord>(`/api/games/${encodeURIComponent(input.gameId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      fen: input.fen,
      turn: input.turn,
      moveHistory: input.moveHistory,
      status: input.status,
    }),
  });
}

// Viewer/spectate endpoint is not available yet in the Rust backend.
// Keep this as a best-effort no-op so the watcher UI can load without failing.
export async function joinGameAsViewer(gameId: string): Promise<ChessGameRecord> {
  const game = await getGameById(gameId);
  if (!game) {
    throw new Error("Unable to join game: game not found.");
  }
  return game;
}
