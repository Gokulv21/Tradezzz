import { SignIn, SignUp, useAuth, useUser } from "@clerk/react";
import { useActionMutation } from "@agent-native/core/client/hooks";
import { IconCheck, IconCloudLock } from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { isClerkConfigured } from "./ClerkProviderWrapper";

function ClerkSignedInSync() {
  const { user } = useUser();
  const syncMutation = useActionMutation("sync-clerk-user");
  const syncedIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user?.id || syncedIdRef.current === user.id) return;
    syncedIdRef.current = user.id;
    syncMutation.mutate(
      {
        clerkUserId: user.id,
        email: user.primaryEmailAddress?.emailAddress ?? "",
        fullName: user.fullName ?? "",
      },
      {
        onError: (err) => {
          toast.error(
            err instanceof Error ? err.message : "Failed to sync Clerk user",
          );
        },
      },
    );
  }, [user?.id, user?.primaryEmailAddress?.emailAddress, user?.fullName]);

  if (!user) return null;

  return (
    <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900">
      <div className="flex items-center gap-1.5 font-semibold">
        <IconCheck size={15} /> Signed in via Clerk
      </div>
      <div>
        Account: {user.fullName || user.primaryEmailAddress?.emailAddress}
      </div>
      <div className="text-emerald-700">Clerk ID: {user.id}</div>
    </div>
  );
}

export default function ClerkAuthPanel() {
  const [mode, setMode] = useState<"SIGN_IN" | "SIGN_UP">("SIGN_IN");
  const configured = isClerkConfigured();
  const { isSignedIn } = configured ? useAuth() : { isSignedIn: false };

  return (
    <section className="panel space-y-4">
      <div className="safety-head">
        <span className="shield-icon">
          <IconCloudLock size={20} />
        </span>
        <div>
          <h2>Clerk Cloud Auth</h2>
          <p>
            {configured
              ? "Connected — Email, Google OAuth & 2FA enabled"
              : "Add VITE_CLERK_PUBLISHABLE_KEY to .env to enable"}
          </p>
        </div>
      </div>

      {!configured ? (
        <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">
            Quick 2-minute Clerk setup (Free up to 10,000 users):
          </p>
          <ol className="list-decimal space-y-1 pl-4">
            <li>
              Sign up at <strong>dashboard.clerk.com</strong> and create an
              application (Tradezzz).
            </li>
            <li>
              Copy your <strong>Publishable Key</strong> (<code>pk_test_...</code>).
            </li>
            <li>
              Add <code>VITE_CLERK_PUBLISHABLE_KEY=pk_test_...</code> to your{" "}
              <code>.env</code> file and restart <code>npm run dev</code>.
            </li>
          </ol>
        </div>
      ) : isSignedIn ? (
        <ClerkSignedInSync />
      ) : (
        <>
          <div className="flex gap-2 text-xs">
            <button
              type="button"
              onClick={() => setMode("SIGN_IN")}
              className={`rounded-md border px-3 py-1 font-medium ${
                mode === "SIGN_IN"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setMode("SIGN_UP")}
              className={`rounded-md border px-3 py-1 font-medium ${
                mode === "SIGN_UP"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground"
              }`}
            >
              Create account
            </button>
          </div>

          <div className="overflow-x-auto">
            {mode === "SIGN_IN" ? (
              <SignIn routing="hash" />
            ) : (
              <SignUp routing="hash" />
            )}
          </div>
        </>
      )}
    </section>
  );
}
