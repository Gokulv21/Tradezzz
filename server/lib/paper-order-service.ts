import { fail } from "@agent-native/core/action";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "../db.js";
import { simulatePaperFill } from "./paper-engine.js";
import { evaluatePreTradeRisk } from "./risk-engine.js";

export interface ExecutePaperOrderParams {
  ownerEmail: string;
  orgId?: string | null | undefined;
  instrumentId: string;
  side: "BUY" | "SELL";
  qty: number;
  stopLoss?: number;
  target1?: number;
  timeframe?: "1d" | "15m" | "5m" | "1m";
}

export interface ExecutePaperOrderResult {
  orderId: string;
  symbol: string;
  side: "BUY" | "SELL";
  qty: number;
  fillPrice: number;
  chargesInr: number;
  realizedPnlInr: number;
  newCashBalanceInr: number;
}

/**
 * Executes a simulated BUY or SELL paper order inside a DB transaction,
 * enforcing Risk Engine limits and NSE statutory charges.
 */
export async function executePaperOrder(
  params: ExecutePaperOrderParams,
): Promise<ExecutePaperOrderResult> {
  const {
    ownerEmail,
    orgId,
    instrumentId,
    side,
    qty,
    stopLoss = 0,
    target1 = 0,
    timeframe = "1d",
  } = params;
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
          eq(schema.historicalCandles.timeframe, timeframe),
        ),
      )
      .orderBy(desc(schema.historicalCandles.timestampUtc))
      .limit(1);

    if (!latestCandle) {
      fail(
        `No stored OHLCV price found for ${instrument.symbol}. Sync free Yahoo Finance candles first.`,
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
      if (!riskCheck.approved) {
        fail(
          `Order blocked by Risk Engine: ${riskCheck.rejectionReason ?? "risk limit exceeded"}.`,
          {
            errorCode: riskCheck.rejectionReason ?? "RISK_REJECTED",
            statusCode: 400,
          },
        );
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
          (existingPos.avgEntryPrice * existingPos.qty + fill.fillPrice * qty) /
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
}
