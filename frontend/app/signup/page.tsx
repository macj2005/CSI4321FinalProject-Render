"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { getSessionUser, signUpUser } from "@/lib/frontend-api";

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unexpected sign-up error.";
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

export default function SignUpPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await signUpUser({ username, email, password });
      setSuccessMessage(`Account created for ${user.username}.`);
      setPassword("");
      setConfirmPassword("");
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
      <h1 className="text-2xl font-bold">Create Account / Sign Up</h1>
      <p className="mt-2 text-sm muted-text">
        Create your account to unlock profile features, friend matches, and broadcast games.
      </p>

      <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Username</span>
          <input
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="input-field"
            required
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium">Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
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

        <label className="block">
          <span className="mb-1 block text-sm font-medium">Confirm Password</span>
          <input
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className="input-field"
            required
          />
        </label>

        <button type="submit" disabled={isSubmitting} className="btn-primary w-full px-4 py-2 text-sm">
          {isSubmitting ? "Creating account..." : "Create account"}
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
        Already have an account?{" "}
        <Link href="/login" className="link-primary">
          Log in
        </Link>
      </p>
    </section>
  );
}
