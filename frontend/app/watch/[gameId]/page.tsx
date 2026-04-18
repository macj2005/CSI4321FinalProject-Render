import WatchGameClient from "./watch-game-client";

export default async function WatchGamePage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  return <WatchGameClient gameId={gameId} />;
}
