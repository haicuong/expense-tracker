"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { login, logout, register } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import type { LoginActionState, RegisterActionState } from "@/schemas/user";

export type AuthMode = "signin" | "signup";

const inputClassName =
  "w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20";

/** Run an auth Server Action and refresh the current route on success. */
async function runAuthAction<
  TState extends LoginActionState | RegisterActionState,
>(
  action: (formData: FormData) => Promise<TState>,
  formData: FormData,
  refresh: () => void,
): Promise<TState> {
  try {
    const result = await action(formData);
    if (result.success) {
      refresh();
    }
    return result;
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Authentication failed.",
    } as TState;
  }
}

/** Interactive sign-in / sign-up form wired to auth Server Actions. */
export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signin");

  const [loginState, loginFormAction, isLoginPending] = useActionState(
    (_prevState: LoginActionState | null, formData: FormData) =>
      runAuthAction(login, formData, router.refresh),
    null,
  );

  const [registerState, registerFormAction, isRegisterPending] = useActionState(
    (_prevState: RegisterActionState | null, formData: FormData) =>
      runAuthAction(register, formData, router.refresh),
    null,
  );

  const isSignUp = mode === "signup";
  const formAction = isSignUp ? registerFormAction : loginFormAction;
  const isPending = isSignUp ? isRegisterPending : isLoginPending;
  const state = isSignUp ? registerState : loginState;

  const nameError =
    isSignUp && registerState && !registerState.success
      ? registerState.fieldErrors?.name?.[0]
      : undefined;
  const emailError =
    state && !state.success ? state.fieldErrors?.email?.[0] : undefined;
  const passwordError =
    state && !state.success ? state.fieldErrors?.password?.[0] : undefined;

  const toggleMode = () => setMode(isSignUp ? "signin" : "signup");

  return (
    <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm">
      <div className="mb-6 space-y-1">
        <h1 className="text-xl font-semibold tracking-tight">
          {isSignUp ? "Create an account" : "Sign in"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isSignUp
            ? "Enter your details below to create an account."
            : "Enter your credentials below to sign in."}
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Authentication mode"
        className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
      >
        <Button
          type="button"
          role="tab"
          aria-selected={!isSignUp}
          variant={!isSignUp ? "default" : "ghost"}
          size="sm"
          onClick={() => setMode("signin")}
        >
          Sign In
        </Button>
        <Button
          type="button"
          role="tab"
          aria-selected={isSignUp}
          variant={isSignUp ? "default" : "ghost"}
          size="sm"
          onClick={() => setMode("signup")}
        >
          Sign Up
        </Button>
      </div>

      <form action={formAction} noValidate className="space-y-4">
        {isSignUp && (
          <div className="space-y-1.5">
            <label htmlFor="name" className="block text-sm font-medium">
              Name
            </label>
            <input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Alice Smith"
              aria-invalid={Boolean(nameError)}
              className={inputClassName}
            />
            {nameError && (
              <p className="text-xs text-destructive">{nameError}</p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="email" className="block text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="alice@example.com"
            aria-invalid={Boolean(emailError)}
            className={inputClassName}
          />
          {emailError && (
            <p className="text-xs text-destructive">{emailError}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="block text-sm font-medium">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={isSignUp ? "new-password" : "current-password"}
            placeholder="At least 8 characters"
            aria-invalid={Boolean(passwordError)}
            className={inputClassName}
          />
          {passwordError && (
            <p className="text-xs text-destructive">{passwordError}</p>
          )}
        </div>

        {state?.message && (
          <div
            role="status"
            className={
              !state.success
                ? "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
                : "rounded-lg border border-border bg-muted px-3 py-2 text-sm text-foreground"
            }
          >
            {state.message}
          </div>
        )}

        <Button type="submit" disabled={isPending} className="w-full">
          {isPending
            ? "Submitting..."
            : isSignUp
              ? "Create Account"
              : "Sign In"}
        </Button>
      </form>

      <div className="mt-5 text-center text-sm text-muted-foreground">
        {isSignUp ? "Already have an account?" : "Need an account?"}{" "}
        <button
          type="button"
          onClick={toggleMode}
          className="font-medium text-foreground underline underline-offset-4 hover:opacity-80"
        >
          {isSignUp ? "Sign in" : "Sign up"}
        </button>
      </div>
    </div>
  );
}

/** Client button that invokes the logout Server Action and refreshes the page. */
export function SignOutButton() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleSignOut() {
    setError(null);
    setIsPending(true);
    try {
      await logout();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign out failed.");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={isPending}
        onClick={handleSignOut}
      >
        {isPending ? "Signing out..." : "Sign Out"}
      </Button>
      {error && (
        <p role="status" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
