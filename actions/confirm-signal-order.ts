import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { evaluatePreTradeRisk } from "../server/lib/risk-engine.js";

export default defineAction({
  description:
    "Mode B explicit user confirmation for a trade signal. Enforces idempotency, Risk Engine validation, and broker/compliance gates before any real order.",
  schema: z.object({
    signalId: z.string().min(1).describe("Signal ID being confirmed"),
    idempotencyKey: z
      .string()
      .min(6)
      .describe("Unique client idempotency key to prevent duplicate orders"),
  }),
  run: async ({ signalId, idempotencyKey }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    const now = new Date().toISOString();
    const db = getDb();

    const [dup] = await db
      .select()
      .from(schema.executionOrders)
      .where(
        and(
          eq(schema.executionOrders.ownerEmail, ownerEmail),
          eq(schema.executionOrders.idempotencyKey, idempotencyKey),
        ),
      )
      .limit(1);

    if (dup) {
      fail("Duplicate order prevented by idempotency key.", {
        errorCode: "DUPLICATE_ORDER",
        statusCode: 409,
      });
    }

    const [signal] = await db
      .select()
      .from(schema.signals)
      .where(
        and(
          eq(schema.signals.id, signalId),
          eq(schema.signals.ownerEmail, ownerEmail),
        ),
      )
      .limit(1);

    if (!signal) {
      fail("Signal not found", { errorCode: "NOT_FOUND", statusCode: 404 });
    }
    if (signal.decision !== "BUY" && signal.decision !== "SELL") {
      fail(`Cannot confirm a ${signal.decision} signal as an order.`, {
        errorCode: "INVALID_SIGNAL_DECISION",
        statusCode: 400,
      });
    }

    const [profile] = await db
      .select()
      .from(schema.userProfiles)
      .where(eq(schema.userProfiles.ownerEmail, ownerEmail))
      .limit(1);

    const [riskProfile] = await db
      .select()
      .from(schema.riskProfiles)
      .where(eq(schema.riskProfiles.ownerEmail, ownerEmail))
      .limit(1);

    const riskCheck = evaluatePreTradeRisk({
      entryPrice: signal.currentPrice,
      stopLoss: signal.stopLoss,
      tickSize: 0.05,
      lotSize: 1,
      limits: {
        capitalAllocatedInr: profile?.capitalAllocatedInr ?? 100000,
        maxRiskPerTradePct: riskProfile?.maxRiskPerTradePct ?? 1.0,
        maxDailyLossInr: riskProfile?.maxDailyLossInr ?? 2000,
        maxPositionSizePct: riskProfile?.maxPositionSizePct ?? 15,
        maxOrderValueInr: riskProfile?.maxOrderValueInr ?? 50000,
        maxSimultaneousPositions: riskProfile?.maxSimultaneousPositions ?? 5,
        killSwitchActive: riskProfile?.killSwitchActive ?? false,
        dailyLockActive: riskProfile?.dailyLockActive ?? false,
      },
    });

    if (!riskCheck.approved) {
      fail(`Rejected by Risk Engine: ${riskCheck.rejectionReason}`, {
        errorCode: riskCheck.rejectionReason ?? "RISK_REJECTED",
        statusCode: 403,
      });
    }

    const brokers = await db
      .select()
      .from(schema.brokerConnections)
      .where(eq(schema.brokerConnections.ownerEmail, ownerEmail));

    const orderBroker = brokers.find(
      (b) => b.status === "ACTIVE" && b.permissionScope === "ORDER_PLACEMENT",
    );

    if (!orderBroker) {
      fail(
        "No active broker with ORDER_PLACEMENT permission is connected. Real order routing is blocked; use Paper Trading (/paper-trading) to test.",
        { errorCode: "BROKER_ORDER_PERMISSION_REQUIRED", statusCode: 400 },
      );
    }

    const orderId = crypto.randomUUID();
    await db.insert(schema.executionOrders).values({
      id: orderId,
      ownerEmail,
      orgId,
      signalId: signal.id,
      brokerCode: orderBroker.brokerCode,
      symbol: signal.symbol,
      exchange: signal.exchange,
      side: signal.decision,
      qty: Math.max(1, signal.suggestedQty),
      orderPrice: signal.currentPrice,
      stopLoss: signal.stopLoss,
      target1: signal.target1,
      executionMode: "USER_CONFIRMED",
      idempotencyKey,
      status: "PENDING_CONFIRMATION",
      createdAt: now,
      updatedAt: now,
    });

    return { orderId, status: "PENDING_CONFIRMATION" };
  },
});
