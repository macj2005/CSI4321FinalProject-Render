"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { getSessionUser, loginUser } from "@/lib/frontend-api";

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected login error.";
}

function getPostAuthPath(): string {
  if (typeof window === "undefined") {
    return "/profile";
  }
  const nextPath = new URLSearchParams(window.location.search).get("next");
  if (!nextPath || !nextPath.startsWith("/")) {
    return "/profile";
  }
  return nextPath;
}

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    setIsSubmitting(true);
    try {
      const user = await loginUser({ identifier, password });
      setSuccessMessage(`Welcome back, ${user.username}.`);
      setPassword("");
      router.push(getPostAuthPath());
      router.refresh();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  useEffect(() => {
    let isMounted = true;
    void getSessionUser().then((user) => {
      if (!isMounted || !user) {
        return;
      }
      router.replace(getPostAuthPath());
    });
    return () => {
      isMounted = false;
    };
  }, [router]);

  return (
    <section className="mx-auto w-full max-w-xl surface-card p-6">
      <h1 className="text-2xl font-bold">Login</h1>
      <p className="mt-2 text-sm muted-text">
        Log in with your username or email to continue to your profile and game modes.
      </p>

      <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Username or Email</span>
          <input
            type="text"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            className="input-field"
            required
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium">Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="input-field"
            required
          />
        </label>

        <button type="submit" disabled={isSubmitting} className="btn-primary w-full px-4 py-2 text-sm">
          {isSubmitting ? "Logging in..." : "Log in"}
        </button>
      </form>

      {errorMessage ? <p className="status-error mt-4 px-3 py-2 text-sm">{errorMessage}</p> : null}

      {successMessage ? (
        <div className="status-success mt-4 px-3 py-2 text-sm">
          <p>{successMessage}</p>
          <Link href="/mode" className="link-primary mt-2 inline-block">
            Continue to play modes
          </Link>
        </div>
      ) : null}

      <p className="mt-4 text-sm muted-text">
        Need an account?{" "}
        <Link href="/signup" className="link-primary">
          Create one
        </Link>
      </p>
    </section>
  );
}
