import {
  INITIAL_FEN,
  createInitialPosition,
  positionToFen,
  tryMove,
} from "@/lib/chess";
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

const BROADCAST_TITLE_SUFFIX = "'s broadcast";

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

function inferGameTitle(input: CreateGameInput): string {
  const explicitTitle = input.title?.trim();
  if (explicitTitle) {
    return explicitTitle;
  }
  if (input.mode === "broadcast") {
    return `${input.hostName}${BROADCAST_TITLE_SUFFIX}`;
  }
  if (input.peerFriendName?.trim()) {
    return `${input.hostName} vs ${input.peerFriendName.trim()}`;
  }
  return `${input.hostName}'s game`;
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
  return toUserProfile(user);
}

// TODO: Replace localStorage with Rust backend session lookup API.
export async function getSessionUser(): Promise<UserProfile | null> {
  ensureSeedData();

  const session = readStorage<StoredSession>(STORAGE_KEYS.session, { userId: null });
  if (!session.userId) {
    return null;
  }

  const users = readStorage<StoredUser[]>(STORAGE_KEYS.users, []);
  const user = users.find((candidate) => candidate.id === session.userId);
  return user ? toUserProfile(user) : null;
}

// TODO: Replace localStorage with Rust backend session/logout API.
export async function logoutUser(): Promise<void> {
  ensureSeedData();
  writeStorage(STORAGE_KEYS.session, { userId: null });
}

// TODO: Replace localStorage with Rust backend game creation API.
export async function createGame(input: CreateGameInput): Promise<ChessGameRecord> {
  ensureSeedData();

  const now = getNowIso();
  const newGame: ChessGameRecord = {
    id: createId("game"),
    title: inferGameTitle(input),
    mode: input.mode,
    status: "active",
    hostUserId: input.hostUserId ?? null,
    hostName: input.hostName.trim() || "Guest",
    peerFriendId: input.peerFriendId ?? null,
    peerFriendName: input.peerFriendName?.trim() || null,
    fen: INITIAL_FEN,
    turn: "w",
    moveHistory: [],
    viewerCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const games = readStorage<ChessGameRecord[]>(STORAGE_KEYS.games, []);
  games.push(newGame);
  writeStorage(STORAGE_KEYS.games, games);
  return newGame;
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

  const friends = readStorage<FriendProfile[]>(STORAGE_KEYS.friends, []);
  const duplicate = friends.find(
    (friend) => normalizeIdentity(friend.displayName) === normalizeIdentity(normalized),
  );
  if (duplicate) {
    throw new Error("That friend already exists in your list.");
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

// TODO: Replace localStorage with Rust backend active-game listing API.
export async function listBroadcastGames(): Promise<ChessGameRecord[]> {
  ensureSeedData();

  const games = readStorage<ChessGameRecord[]>(STORAGE_KEYS.games, []);
  return games
    .filter((game) => game.mode === "broadcast" && game.status === "active")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

// TODO: Replace localStorage with Rust backend game lookup API.
export async function getGameById(gameId: string): Promise<ChessGameRecord | null> {
  ensureSeedData();
  const games = readStorage<ChessGameRecord[]>(STORAGE_KEYS.games, []);
  return games.find((game) => game.id === gameId) ?? null;
}

// TODO: Replace localStorage with Rust backend move/state update API.
export async function updateGameState(input: UpdateGameInput): Promise<ChessGameRecord> {
  ensureSeedData();

  const games = readStorage<ChessGameRecord[]>(STORAGE_KEYS.games, []);
  const gameIndex = games.findIndex((game) => game.id === input.gameId);
  if (gameIndex === -1) {
    throw new Error("Unable to update game state: game not found.");
  }

  const nextGame: ChessGameRecord = {
    ...games[gameIndex],
    fen: input.fen,
    turn: input.turn,
    moveHistory: [...input.moveHistory],
    status: input.status,
    updatedAt: getNowIso(),
  };

  games[gameIndex] = nextGame;
  writeStorage(STORAGE_KEYS.games, games);
  return nextGame;
}

// TODO: Replace localStorage with Rust backend spectator join API.
export async function joinGameAsViewer(gameId: string): Promise<ChessGameRecord> {
  ensureSeedData();

  const games = readStorage<ChessGameRecord[]>(STORAGE_KEYS.games, []);
  const gameIndex = games.findIndex((game) => game.id === gameId);
  if (gameIndex === -1) {
    throw new Error("Unable to join game: game not found.");
  }

  const current = games[gameIndex];
  const updated: ChessGameRecord = {
    ...current,
    viewerCount: current.viewerCount + 1,
    updatedAt: getNowIso(),
  };

  games[gameIndex] = updated;
  writeStorage(STORAGE_KEYS.games, games);
  return updated;
}
