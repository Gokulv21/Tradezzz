import {
  useActionMutation,
  useActionQuery,
} from "@agent-native/core/client/hooks";
import { IconBell, IconCheck, IconShieldCheck } from "@tabler/icons-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";

interface NotificationRow {
  id: string;
  category: string;
  title: string;
  body: string;
  symbol: string;
  dataStatus: string;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsView() {
  const { data, isLoading } = useActionQuery("list-notifications", {
    limit: 30,
  });
  const markRead = useActionMutation("mark-notification-read");

  const items = (data?.items ?? []) as NotificationRow[];
  const unreadCount = data?.unreadCount ?? 0;

  const handleMarkAll = () => {
    markRead.mutate(
      {},
      {
        onSuccess: () => toast.success("All notifications marked as read."),
      },
    );
  };

  return (
    <div className="space-y-6">
      <div className="welcome-row">
        <div>
          <div className="eyebrow welcome-eyebrow">
            <span className="status-dot" /> ALERTS &amp; OPPORTUNITIES
          </div>
          <h1>
            Notifications<span className="heading-dot">.</span>
          </h1>
          <p>
            Deduplicated BUY/SELL opportunities, risk alerts, and system notices.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAll}
            disabled={markRead.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            <IconCheck size={15} /> Mark all read ({unreadCount})
          </button>
        )}
      </div>

      <section className="panel space-y-4">
        {isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : items.length === 0 ? (
          <div className="signal-empty">
            <span>
              <IconBell size={23} />
            </span>
            <div>
              <strong>No notifications yet</strong>
              <p>
                BUY or SELL signals from Trading Signals automatically generate
                alerts here.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-4 space-y-1.5 ${
                  n.isRead ? "border-border bg-background" : "border-primary/40 bg-primary/5"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <strong className="text-sm">{n.title}</strong>
                    <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-medium">
                      {n.dataStatus}
                    </span>
                  </div>
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => markRead.mutate({ id: n.id })}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Mark read
                    </button>
                  )}
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs text-muted-foreground">
                  {n.body}
                </pre>
              </div>
            ))}
          </div>
        )}

        <div className="disclaimer">
          <IconShieldCheck size={15} /> Opening a notification never places an
          order. Mode B requires explicit user confirmation.
        </div>
      </section>
    </div>
  );
}
