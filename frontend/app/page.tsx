import ChessboardView from "./chessboard";

export default function Home() {
  return (
    <div className="min-h-screen bg-zinc-100 p-6">
      <main className="mx-auto flex min-h-[calc(100vh-3rem)] w-full max-w-3xl items-center justify-center rounded-2xl bg-white p-6 shadow-sm">
        <ChessboardView />
      </main>
    </div>
  );
}
