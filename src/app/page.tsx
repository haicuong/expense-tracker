import { Suspense } from "react";
import { AuthForm, SignOutButton } from "@/components/auth-form";
import { getUser } from "@/lib/dal";

async function AuthContent() {
  const user = await getUser();

  if (user) {
    return (
      <div className="w-full max-w-md space-y-5 rounded-xl border border-border bg-card p-6 text-card-foreground shadow-sm">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight">Signed in</h1>
          <p className="text-sm text-muted-foreground">
            Your session cookie is present and JWT signature verified.
          </p>
        </div>

        <dl className="space-y-2 rounded-lg border border-border bg-muted/50 p-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">User ID</dt>
            <dd className="font-mono">{user.id}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Name</dt>
            <dd>{user.name}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Email</dt>
            <dd>{user.email}</dd>
          </div>
        </dl>

        <SignOutButton />
      </div>
    );
  }

  return <AuthForm />;
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground shadow-sm">
          Checking session...
        </div>
      }
    >
      <AuthContent />
    </Suspense>
  );
}
