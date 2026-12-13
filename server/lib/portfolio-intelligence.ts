export interface HoldingInput {
  symbol: string;
  exchange: string;
  sector: string;
  qty: number;
  avgPrice: number;
  lastPrice: number;
  investedInr: number;
  currentValueInr: number;
  unrealizedPnlInr: number;
}

export interface PortfolioInsight {
  severity: "INFO" | "WARNING";
  code: string;
  message: string;
}

export interface PortfolioSummary {
  totalInvestedInr: number;
  totalCurrentValueInr: number;
  totalUnrealizedPnlInr: number;
  totalReturnPct: number;
  sectorBreakdown: Array<{ sector: string; valueInr: number; weightPct: number }>;
  stockExposures: Array<{
    symbol: string;
    valueInr: number;
    weightPct: number;
    unrealizedPnlInr: number;
  }>;
  insights: PortfolioInsight[];
}

export function analyzePortfolioIntelligence(
  holdings: HoldingInput[],
): PortfolioSummary {
  if (holdings.length === 0) {
    return {
      totalInvestedInr: 0,
      totalCurrentValueInr: 0,
      totalUnrealizedPnlInr: 0,
      totalReturnPct: 0,
      sectorBreakdown: [],
      stockExposures: [],
      insights: [],
    };
  }

  const totalInvestedInr = Number(
    holdings.reduce((s, h) => s + h.investedInr, 0).toFixed(2),
  );
  const totalCurrentValueInr = Number(
    holdings.reduce((s, h) => s + h.currentValueInr, 0).toFixed(2),
  );
  const totalUnrealizedPnlInr = Number(
    holdings.reduce((s, h) => s + h.unrealizedPnlInr, 0).toFixed(2),
  );
  const totalReturnPct =
    totalInvestedInr > 0
      ? Number(((totalUnrealizedPnlInr / totalInvestedInr) * 100).toFixed(2))
      : 0;

  const sectorMap = new Map<string, number>();
  for (const h of holdings) {
    sectorMap.set(
      h.sector || "General",
      (sectorMap.get(h.sector || "General") ?? 0) + h.currentValueInr,
    );
  }

  const sectorBreakdown = Array.from(sectorMap.entries())
    .map(([sector, valueInr]) => ({
      sector,
      valueInr: Number(valueInr.toFixed(2)),
      weightPct:
        totalCurrentValueInr > 0
          ? Number(((valueInr / totalCurrentValueInr) * 100).toFixed(2))
          : 0,
    }))
    .sort((a, b) => b.weightPct - a.weightPct);

  const stockExposures = holdings
    .map((h) => ({
      symbol: h.symbol,
      valueInr: Number(h.currentValueInr.toFixed(2)),
      weightPct:
        totalCurrentValueInr > 0
          ? Number(
              ((h.currentValueInr / totalCurrentValueInr) * 100).toFixed(2),
            )
          : 0,
      unrealizedPnlInr: Number(h.unrealizedPnlInr.toFixed(2)),
    }))
    .sort((a, b) => b.weightPct - a.weightPct);

  const insights: PortfolioInsight[] = [];
  for (const st of stockExposures) {
    if (st.weightPct > 25) {
      insights.push({
        severity: "WARNING",
        code: "OVER_CONCENTRATED_STOCK",
        message: `${st.symbol} represents ${st.weightPct}% of portfolio value (>25% single-stock concentration).`,
      });
    }
  }
  for (const sec of sectorBreakdown) {
    if (sec.weightPct > 35) {
      insights.push({
        severity: "WARNING",
        code: "EXCESSIVE_SECTOR_EXPOSURE",
        message: `${sec.sector} sector accounts for ${sec.weightPct}% of portfolio value (>35% sector limit).`,
      });
    }
  }

  return {
    totalInvestedInr,
    totalCurrentValueInr,
    totalUnrealizedPnlInr,
    totalReturnPct,
    sectorBreakdown,
    stockExposures,
    insights,
  };
}
