import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import { IconPlugConnected, IconShieldCheck } from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

interface BrokerItem {
  code: "ZERODHA_KITE" | "UPSTOX" | "ANGEL_ONE" | "DHAN";
  name: string;
  tokenExpiryNote: string;
  rateLimitNote: string;
  requiredSecretKey: string;
  connection: {
    status: string;
    permissionScope: string;
    lastSyncAt: string;
  } | null;
}

export default function BrokerConnectionsView() {
  const { data, isLoading } = useActionQuery("list-broker-connections", {});
  const connectMutation = useActionMutation("connect-broker-oauth");
  const disconnectMutation = useActionMutation("disconnect-broker");

  const handleConnect = (brokerCode: BrokerItem["code"]) => {
    connectMutation.mutate(
      { brokerCode },
      {
        onSuccess: (res: { authorizeUrl?: string }) => {
          if (res.authorizeUrl) {
            window.open(res.authorizeUrl, "_blank", "noopener,noreferrer");
            toast.success("Official OAuth login opened in a new tab.");
          }
        },
        onError: (err) => {
          toast.error(
            err instanceof Error ? err.message : "Unable to start OAuth",
          );
        },
      },
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const brokers = (data?.brokers ?? []) as BrokerItem[];

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> OFFICIAL BROKER OAUTH
          </div>
          <h1>
            Broker connections<span className="heading-dot">.</span>
          </h1>
          <p>
            Read-only account sync via official Indian broker OAuth APIs. Never
            share your broker password, PIN, or TOTP secret.
          </p>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {brokers.map((b) => {
          const isConnected =
            b.connection?.status === "READ_ONLY_CONNECTED" ||
            b.connection?.status === "ACTIVE";
          return (
            <section key={b.code} className="panel space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="shield-icon">
                    <IconPlugConnected size={18} />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold">{b.name}</h2>
                    <div className="text-xs text-muted-foreground">
                      {b.code} · {b.connection?.permissionScope ?? "READ_ONLY"}
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    isConnected
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {b.connection?.status ?? "DISCONNECTED"}
                </span>
              </div>

              <div className="space-y-1 text-xs text-muted-foreground">
                <div>• {b.tokenExpiryNote}</div>
                <div>• {b.rateLimitNote}</div>
                <div>
                  • Required vault key: <code>{b.requiredSecretKey}</code>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                {isConnected ? (
                  <button
                    type="button"
                    onClick={() =>
                      disconnectMutation.mutate(
                        { brokerCode: b.code },
                        {
                          onSuccess: () =>
                            toast.success(`${b.name} disconnected.`),
                        },
                      )
                    }
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    Disconnect
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={connectMutation.isPending}
                    onClick={() => handleConnect(b.code)}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
                  >
                    Connect read-only OAuth
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <div className="disclaimer">
        <IconShieldCheck size={15} /> Broker access tokens stay encrypted
        server-side and are never exposed to the browser or logs.
      </div>
    </div>
  );
}
