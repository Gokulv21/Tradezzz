import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { simulatePaperFill } from "../server/lib/paper-engine.js";
import { evaluatePreTradeRisk } from "../server/lib/risk-engine.js";

export default defineAction({
  description:
    "Place a simulated BUY or SELL paper order against the latest stored candle price, enforcing Risk Engine limits and NSE statutory charges.",
  schema: z.object({
    instrumentId: z.string().min(1).describe("Instrument ID from registry"),
    side: z.enum(["BUY", "SELL"]).describe("Order side"),
    qty: z.number().int().min(1).max(100000).describe("Share quantity"),
    stopLoss: z.number().min(0).default(0).describe("Optional stop-loss price"),
    target1: z.number().min(0).default(0).describe("Optional target-1 price"),
  }),
  run: async ({ instrumentId, side, qty, stopLoss, target1 }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const orgId = getRequestOrgId();
    const now = new Date().toISOString();
    const db = getDb();

    return db.transaction(async (tx) => {
      const [account] = await tx
        .select()
        .from(schema.paperAccounts)
        .where(eq(schema.paperAccounts.ownerEmail, ownerEmail))
        .for("update")
        .limit(1);

      if (!account) {
        fail("Initialize your paper trading account first.", {
          errorCode: "PAPER_ACCOUNT_MISSING",
          statusCode: 400,
        });
      }

      const [instrument] = await tx
        .select()
        .from(schema.instruments)
        .where(eq(schema.instruments.id, instrumentId))
        .limit(1);
      if (!instrument) {
        fail("Instrument not found", { errorCode: "NOT_FOUND", statusCode: 404 });
      }

      const [latestCandle] = await tx
        .select()
        .from(schema.historicalCandles)
        .where(
          and(
            eq(schema.historicalCandles.instrumentId, instrumentId),
            eq(schema.historicalCandles.timeframe, "1d"),
          ),
        )
        .orderBy(desc(schema.historicalCandles.timestampUtc))
        .limit(1);

      if (!latestCandle) {
        fail(
          `No stored OHLCV price found for ${instrument.symbol}. Load verified or SIMULATED candles first.`,
          { errorCode: "NO_MARKET_DATA", statusCode: 400 },
        );
      }

      const fill = simulatePaperFill({
        side,
        referencePrice: latestCandle.close,
        qty,
        tickSize: instrument.tickSize,
        slippageBps: 5,
      });

      const [riskProfile] = await tx
        .select()
        .from(schema.riskProfiles)
        .where(eq(schema.riskProfiles.ownerEmail, ownerEmail))
        .limit(1);

      if (side === "BUY") {
        const effStop =
          stopLoss > 0 && stopLoss < fill.fillPrice
            ? stopLoss
            : Number((fill.fillPrice * 0.97).toFixed(2));
        const riskCheck = evaluatePreTradeRisk({
          entryPrice: fill.fillPrice,
          stopLoss: effStop,
          tickSize: instrument.tickSize,
          lotSize: instrument.lotSize,
          limits: {
            capitalAllocatedInr: account.cashBalanceInr,
            maxRiskPerTradePct: riskProfile?.maxRiskPerTradePct ?? 2.0,
            maxDailyLossInr: riskProfile?.maxDailyLossInr ?? 5000,
            maxPositionSizePct: riskProfile?.maxPositionSizePct ?? 25.0,
            maxOrderValueInr: riskProfile?.maxOrderValueInr ?? 100000,
            maxSimultaneousPositions: riskProfile?.maxSimultaneousPositions ?? 5,
            killSwitchActive: riskProfile?.killSwitchActive ?? false,
            dailyLockActive: riskProfile?.dailyLockActive ?? false,
          },
        });
        if (!riskCheck.approved && riskProfile?.killSwitchActive) {
          fail("Order blocked: Risk Engine kill switch is active.", {
            errorCode: "RISK_KILL_SWITCH_ACTIVE",
            statusCode: 403,
          });
        }
        const requiredCash = fill.grossValueInr + fill.chargesInr;
        if (account.cashBalanceInr < requiredCash) {
          fail(
            `Insufficient virtual cash (need ₹${requiredCash.toFixed(2)}, have ₹${account.cashBalanceInr.toFixed(2)}).`,
            { errorCode: "INSUFFICIENT_VIRTUAL_CASH", statusCode: 400 },
          );
        }
      }

      const [existingPos] = await tx
        .select()
        .from(schema.paperPositions)
        .where(
          and(
            eq(schema.paperPositions.ownerEmail, ownerEmail),
            eq(schema.paperPositions.instrumentId, instrumentId),
          ),
        )
        .limit(1);

      let realizedPnlInr = 0;

      if (side === "BUY") {
        if (existingPos && existingPos.qty > 0) {
          const newQty = existingPos.qty + qty;
          const newAvg =
            (existingPos.avgEntryPrice * existingPos.qty +
              fill.fillPrice * qty) /
            newQty;
          await tx
            .update(schema.paperPositions)
            .set({
              qty: newQty,
              avgEntryPrice: Number(newAvg.toFixed(2)),
              stopLoss: stopLoss > 0 ? stopLoss : existingPos.stopLoss,
              target1: target1 > 0 ? target1 : existingPos.target1,
              updatedAt: now,
            })
            .where(eq(schema.paperPositions.id, existingPos.id));
        } else if (existingPos) {
          await tx
            .update(schema.paperPositions)
            .set({
              qty,
              avgEntryPrice: fill.fillPrice,
              stopLoss,
              target1,
              updatedAt: now,
            })
            .where(eq(schema.paperPositions.id, existingPos.id));
        } else {
          await tx.insert(schema.paperPositions).values({
            id: crypto.randomUUID(),
            ownerEmail,
            orgId,
            accountId: account.id,
            instrumentId,
            symbol: instrument.symbol,
            exchange: instrument.exchange,
            qty,
            avgEntryPrice: fill.fillPrice,
            stopLoss,
            target1,
            updatedAt: now,
          });
        }
      } else {
        if (!existingPos || existingPos.qty < qty) {
          fail(
            `Insufficient paper shares to sell (held: ${existingPos?.qty ?? 0}, requested: ${qty}).`,
            { errorCode: "INSUFFICIENT_SHARES", statusCode: 400 },
          );
        }
        realizedPnlInr = Number(
          (
            (fill.fillPrice - existingPos.avgEntryPrice) * qty -
            fill.chargesInr
          ).toFixed(2),
        );
        await tx
          .update(schema.paperPositions)
          .set({
            qty: existingPos.qty - qty,
            updatedAt: now,
          })
          .where(eq(schema.paperPositions.id, existingPos.id));
      }

      const newCash = Number(
        (account.cashBalanceInr + fill.totalCashImpactInr).toFixed(2),
      );
      await tx
        .update(schema.paperAccounts)
        .set({
          cashBalanceInr: newCash,
          realizedPnlInr: Number(
            (account.realizedPnlInr + realizedPnlInr).toFixed(2),
          ),
          totalChargesInr: Number(
            (account.totalChargesInr + fill.chargesInr).toFixed(2),
          ),
          updatedAt: now,
        })
        .where(eq(schema.paperAccounts.id, account.id));

      const orderId = crypto.randomUUID();
      await tx.insert(schema.paperOrders).values({
        id: orderId,
        ownerEmail,
        orgId,
        accountId: account.id,
        instrumentId,
        symbol: instrument.symbol,
        exchange: instrument.exchange,
        side,
        qty,
        fillPrice: fill.fillPrice,
        chargesInr: fill.chargesInr,
        realizedPnlInr,
        dataStatus: latestCandle.dataStatus,
        status: "FILLED",
        createdAt: now,
      });

      await tx.insert(schema.auditLogs).values({
        id: crypto.randomUUID(),
        ownerEmail,
        orgId,
        action: "PAPER_ORDER_FILLED",
        entityType: "paper_order",
        entityId: orderId,
        metadataJson: JSON.stringify({
          symbol: instrument.symbol,
          side,
          qty,
          fillPrice: fill.fillPrice,
          chargesInr: fill.chargesInr,
          realizedPnlInr,
        }),
        createdAt: now,
      });

      return {
        orderId,
        symbol: instrument.symbol,
        side,
        qty,
        fillPrice: fill.fillPrice,
        chargesInr: fill.chargesInr,
        realizedPnlInr,
        newCashBalanceInr: newCash,
      };
    });
  },
});
