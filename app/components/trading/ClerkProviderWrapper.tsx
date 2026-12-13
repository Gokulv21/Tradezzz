import {
  ClerkProvider,
  SignIn,
  SignInButton,
  SignUp,
  useAuth,
  UserButton,
} from "@clerk/react";
import { IconChartCandle } from "@tabler/icons-react";
import { useState, type ReactNode } from "react";

const CLERK_KEY =
  typeof import.meta !== "undefined"
    ? (import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ?? "").trim()
    : "";

export function isClerkConfigured(): boolean {
  return CLERK_KEY.startsWith("pk_");
}

export function ClerkProviderWrapper({ children }: { children: ReactNode }) {
  if (!isClerkConfigured()) {
    return <>{children}</>;
  }
  return (
    <ClerkProvider publishableKey={CLERK_KEY} afterSignOutUrl="/">
      {children}
    </ClerkProvider>
  );
}

function ClerkHeaderAuthInner() {
  const { isSignedIn } = useAuth();
  return (
    <div className="flex items-center gap-2">
      {isSignedIn ? (
        <UserButton />
      ) : (
        <SignInButton mode="modal">
          <button
            type="button"
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:opacity-90"
          >
            Sign in
          </button>
        </SignInButton>
      )}
    </div>
  );
}

export function ClerkHeaderAuth() {
  if (!isClerkConfigured()) {
    return null;
  }
  return <ClerkHeaderAuthInner />;
}

function ClerkGateInner({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const [authTab, setAuthTab] = useState<"SIGN_IN" | "SIGN_UP">("SIGN_IN");

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fc]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#7168ed] border-t-transparent" />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f7f8fc] px-4 py-10">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7168ed] text-white">
            <IconChartCandle size={22} stroke={2.2} />
          </span>
          <div>
            <div className="text-2xl font-bold tracking-tight text-[#171a2b]">
              tradezzz<span className="text-[#7168ed]">.</span>
            </div>
            <div className="text-[10px] font-semibold tracking-widest text-[#73778e]">
              INDIAN TRADE INTELLIGENCE
            </div>
          </div>
        </div>

        <div className="mb-4 flex gap-2 rounded-lg border border-[#e9ebf1] bg-white p-1 text-xs font-medium shadow-xs">
          <button
            type="button"
            onClick={() => setAuthTab("SIGN_IN")}
            className={`rounded-md px-4 py-1.5 transition ${
              authTab === "SIGN_IN"
                ? "bg-[#7168ed] text-white"
                : "text-[#686f80] hover:text-[#171a2b]"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => setAuthTab("SIGN_UP")}
            className={`rounded-md px-4 py-1.5 transition ${
              authTab === "SIGN_UP"
                ? "bg-[#7168ed] text-white"
                : "text-[#686f80] hover:text-[#171a2b]"
            }`}
          >
            Create account
          </button>
        </div>

        <div className="flex justify-center">
          {authTab === "SIGN_IN" ? (
            <SignIn routing="hash" />
          ) : (
            <SignUp routing="hash" />
          )}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function ClerkAuthGate({ children }: { children: ReactNode }) {
  if (!isClerkConfigured()) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f8fc] px-4">
        <div className="max-w-md rounded-xl border border-[#e9ebf1] bg-white p-6 text-sm shadow-sm">
          <h1 className="text-lg font-bold text-[#171a2b]">
            Clerk Key Required
          </h1>
          <p className="mt-2 text-[#686f80]">
            Add <code>VITE_CLERK_PUBLISHABLE_KEY=pk_test_...</code> to your{" "}
            <code>.env</code> file and restart <code>npm run dev</code> to
            enable Sign In and Registration.
          </p>
        </div>
      </div>
    );
  }
  return <ClerkGateInner>{children}</ClerkGateInner>;
}
