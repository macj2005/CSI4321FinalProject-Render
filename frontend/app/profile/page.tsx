"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  listBroadcastGames,
  listFriends,
  logoutUser,
  removeFriend,
  updateSessionUsername,
} from "@/lib/frontend-api";
import { useAuthGuard } from "@/lib/use-auth-guard";
import type { UserProfile } from "@/lib/frontend-api";
import type { FriendProfile } from "@/lib/frontend-api";

interface ProfileStats {
  friendsCount: number;
  activeBroadcasts: number;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unable to load profile.";
}

export default function ProfilePage() {
  const { user: sessionUser, isChecking } = useAuthGuard();
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [stats, setStats] = useState<ProfileStats>({ friendsCount: 0, activeBroadcasts: 0 });
  const [isLoading, setIsLoading] = useState(true);
  const [newUsername, setNewUsername] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);
  const [removingFriendId, setRemovingFriendId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    if (isChecking) {
      return;
    }
    if (!sessionUser) {
      return;
    }
    const currentUser = sessionUser;

    let isMounted = true;
    async function loadProfile() {
      try {
        const loadedFriends = await listFriends();
        const broadcastsResult = await listBroadcastGames()
          .then((games) => games.length)
          .catch(() => 0);
        if (!isMounted) {
          return;
        }
        setUser(currentUser);
        setNewUsername(currentUser.username);
        setFriends(loadedFriends);
        setStats({
          friendsCount: loadedFriends.length,
          activeBroadcasts: broadcastsResult,
        });
        setErrorMessage("");
      } catch (error) {
        if (!isMounted) {
          return;
        }
        setErrorMessage(getErrorMessage(error));
      } finally {
        if (!isMounted) {
          return;
        }
        setIsLoading(false);
      }
    }
    void loadProfile();
    return () => {
      isMounted = false;
    };
  }, [isChecking, sessionUser]);

  async function handleLogout() {
    await logoutUser();
    router.push("/");
    router.refresh();
  }

  async function handleRemoveFriend(friendId: string) {
    setErrorMessage("");
    setSuccessMessage("");
    setRemovingFriendId(friendId);
    try {
      await removeFriend(friendId);
      const nextFriends = friends.filter((friend) => friend.id !== friendId);
      setFriends(nextFriends);
      setStats((current) => ({ ...current, friendsCount: nextFriends.length }));
      setSuccessMessage("Friend removed from your list.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setRemovingFriendId(null);
    }
  }

  async function handleUpdateUsername(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setIsSavingName(true);
    try {
      const updated = await updateSessionUsername(newUsername);
      setUser(updated);
      setNewUsername(updated.username);
      setSuccessMessage("Your display name has been updated.");
      router.refresh();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsSavingName(false);
    }
  }

  if (isChecking || isLoading) {
    return (
      <section className="mx-auto w-full max-w-2xl surface-card p-6">
        <h1 className="text-2xl font-bold">Profile</h1>
        <p className="mt-3 text-sm muted-text">Loading your account details...</p>
      </section>
    );
  }

  if (!user || !sessionUser) {
    return null;
  }

  return (
    <div className="space-y-5">
      <section className="surface-card p-6">
        <p className="text-xs font-semibold uppercase tracking-wide muted-text">Account</p>
        <h1 className="mt-1 text-3xl font-bold">{user.username}</h1>
        <p className="mt-2 text-sm muted-text">{user.email}</p>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <article className="surface-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide muted-text">Friends</p>
          <p className="mt-2 text-3xl font-bold">{stats.friendsCount}</p>
          <Link href="/friends" className="link-primary mt-3 inline-block text-sm">
            Manage friends
          </Link>
        </article>
        <article className="surface-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide muted-text">Live broadcasts</p>
          <p className="mt-2 text-3xl font-bold">{stats.activeBroadcasts}</p>
          <Link href="/broadcast" className="link-primary mt-3 inline-block text-sm">
            Open lobby
          </Link>
        </article>
        <article className="surface-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide muted-text">Play now</p>
          <p className="mt-2 text-sm muted-text">Start a peer match or host a broadcast game.</p>
          <Link href="/mode" className="link-primary mt-3 inline-block text-sm">
            Choose mode
          </Link>
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="surface-card p-5">
          <h2 className="text-base font-semibold">Profile Settings</h2>
          <p className="mt-2 text-sm muted-text">Change your username for future logins.</p>
          <form className="mt-4 space-y-3" onSubmit={handleUpdateUsername}>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Display name</span>
              <input
                type="text"
                value={newUsername}
                onChange={(event) => setNewUsername(event.target.value)}
                className="input-field"
                required
              />
            </label>
            <button type="submit" disabled={isSavingName} className="btn-primary px-4 py-2 text-sm">
              {isSavingName ? "Saving..." : "Save name"}
            </button>
          </form>
        </article>

        <article className="surface-card p-5">
          <h2 className="text-base font-semibold">Friend Management</h2>
          {friends.length === 0 ? (
            <p className="mt-2 text-sm muted-text">No friends to manage yet.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {friends.map((friend) => (
                <div key={friend.id} className="surface-soft flex items-center justify-between gap-3 p-3">
                  <div>
                    <p className="font-medium">{friend.displayName}</p>
                    <p className="text-xs muted-text">{friend.online ? "Online" : "Offline"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemoveFriend(friend.id)}
                    disabled={removingFriendId === friend.id}
                    className="rounded border border-red-300 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {removingFriendId === friend.id ? "Removing..." : "Remove"}
                  </button>
                </div>
              ))}
            </div>
          )}
          <Link href="/friends" className="link-primary mt-4 inline-block text-sm">
            Open full friends page
          </Link>
        </article>
      </section>

      <section className="surface-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Session</h2>
            <p className="mt-1 text-sm muted-text">You are currently signed in.</p>
          </div>
          <button type="button" onClick={() => void handleLogout()} className="btn-secondary px-4 py-2 text-sm">
            Log out
          </button>
        </div>
      </section>

      {errorMessage ? <section className="status-error p-4 text-sm">{errorMessage}</section> : null}
      {successMessage ? <section className="status-success p-4 text-sm">{successMessage}</section> : null}
    </div>
  );
}
