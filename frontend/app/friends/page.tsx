"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { addFriend, listFriends, removeFriend } from "@/lib/frontend-api";
import { useAuthGuard } from "@/lib/use-auth-guard";
import type { FriendProfile } from "@/lib/frontend-api";

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected friend list error.";
}

function formatLastSeen(timestamp: string): string {
  return new Date(timestamp).toLocaleString();
}

export default function FriendsPage() {
  const { isChecking } = useAuthGuard();
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [newFriendName, setNewFriendName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [removingFriendId, setRemovingFriendId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function refreshFriends() {
    try {
      const loadedFriends = await listFriends();
      setFriends(loadedFriends);
      setErrorMessage("");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (isChecking) {
      return;
    }
    void refreshFriends();
  }, [isChecking]);

  if (isChecking) {
    return (
      <section className="surface-card p-6">
        <p className="text-sm muted-text">Loading your friend list...</p>
      </section>
    );
  }

  async function handleAddFriend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    setIsAdding(true);
    try {
      const friend = await addFriend(newFriendName);
      setSuccessMessage(`${friend.displayName} added to your friend list.`);
      setNewFriendName("");
      await refreshFriends();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsAdding(false);
    }
  }

  async function handleRemoveFriend(friendId: string) {
    setErrorMessage("");
    setSuccessMessage("");
    setRemovingFriendId(friendId);
    try {
      await removeFriend(friendId);
      const nextFriends = friends.filter((friend) => friend.id !== friendId);
      setFriends(nextFriends);
      setSuccessMessage("Friend removed from your list.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setRemovingFriendId(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className="surface-card p-6">
        <h1 className="text-2xl font-bold">Friends</h1>
        <p className="mt-2 text-sm muted-text">
          Start peer-to-peer matches by choosing someone from your friend list.
        </p>
      </section>

      <section className="surface-card p-5">
        <h2 className="text-base font-semibold">Add a Friend</h2>
        <form className="mt-3 flex flex-col gap-3 sm:flex-row" onSubmit={handleAddFriend}>
          <input
            type="text"
            placeholder="Friend name"
            value={newFriendName}
            onChange={(event) => setNewFriendName(event.target.value)}
            className="input-field"
            required
          />
          <button type="submit" disabled={isAdding} className="btn-primary px-4 py-2 text-sm">
            {isAdding ? "Adding..." : "Add friend"}
          </button>
        </form>
      </section>

      <section className="surface-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Your Friend List</h2>
          <button
            type="button"
            onClick={() => void refreshFriends()}
            className="btn-secondary px-3 py-1.5 text-sm"
          >
            Refresh
          </button>
        </div>

        {isLoading ? <p className="text-sm muted-text">Loading friends...</p> : null}

        {!isLoading && friends.length === 0 ? (
          <p className="text-sm muted-text">
            No friends yet. Add one above to start peer-to-peer games.
          </p>
        ) : null}

        {!isLoading && friends.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {friends.map((friend) => (
              <article key={friend.id} className="surface-soft p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold">{friend.displayName}</h3>
                    <p className="mt-1 text-xs muted-text">
                      Last active: {formatLastSeen(friend.lastActiveAt)}
                    </p>
                  </div>
                  <span className={`chip ${friend.online ? "chip-online" : ""}`}>
                    {friend.online ? "Online" : "Offline"}
                  </span>
                </div>
                <div className="mt-3 flex gap-2">
                  <Link
                    href={`/play?mode=peer&friendId=${friend.id}`}
                    className="btn-primary flex-1 inline-block px-3 py-1.5 text-sm text-center"
                  >
                    Challenge
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleRemoveFriend(friend.id)}
                    disabled={removingFriendId === friend.id}
                    className="rounded border border-red-400 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {removingFriendId === friend.id ? "Removing..." : "Remove"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      {errorMessage ? <section className="status-error p-3 text-sm">{errorMessage}</section> : null}
      {successMessage ? (
        <section className="status-success p-3 text-sm">{successMessage}</section>
      ) : null}
    </div>
  );
}
