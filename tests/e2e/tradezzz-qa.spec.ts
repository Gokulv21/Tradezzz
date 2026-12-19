import { test, expect, type Page, type APIRequestContext } from "playwright/test";

const BASE_URL = "http://localhost:8080";

interface Finding {
  flow: string; step: string; level: "ERROR" | "WARN" | "INFO";
  message: string; url?: string; status?: number; body?: string; screenshot?: string;
}

class Findings {
  private items: Finding[] = [];
  add(f: Finding) { this.items.push(f); console.log(`[${f.level}] ${f.flow} > ${f.step}: ${f.message}`); }
  get() { return this.items; }
}

const findings = new Findings();

function attachListeners(page: Page, flow: string) {
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      const text = msg.text(); const location = msg.location();
      findings.add({ flow, step: "console", level: msg.type() === "error" ? "ERROR" : "WARN", message: `${text} @ ${location.url}:${location.lineNumber}:${location.columnNumber}` });
    }
  });
  page.on("pageerror", (err) => {
    findings.add({ flow, step: "pageerror", level: "ERROR", message: `Uncaught JS exception: ${err.message}` });
  });
  page.on("response", async (res) => {
    if (res.status() >= 400) {
      let body = ""; try { body = await res.text(); } catch { body = "<unreadable>"; }
      findings.add({ flow, step: "network", level: "ERROR", message: `HTTP ${res.status()} on ${res.url()}`, url: res.url(), status: res.status(), body: body.slice(0, 2000) });
    }
  });
}

async function postAction(request: APIRequestContext, actionName: string, body: unknown, flow: string, step: string) {
  const url = `${BASE_URL}/_agent-native/actions/${actionName}`;
  const res = await request.post(url, { data: body, headers: { "Content-Type": "application/json" } });
  let bodyText = ""; try { bodyText = await res.text(); } catch { bodyText = "<unreadable>"; }
  const ok = res.status() === 200;
  findings.add({ flow, step, level: ok ? "INFO" : "ERROR", message: `${actionName} -> ${res.status()}`, url, status: res.status(), body: bodyText });
  return { res, body: bodyText, ok };
}

async function getAction(request: APIRequestContext, actionName: string, params: Record<string, string>, flow: string, step: string) {
  const url = new URL(`${BASE_URL}/_agent-native/actions/${actionName}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await request.get(url.toString());
  let bodyText = ""; try { bodyText = await res.text(); } catch { bodyText = "<unreadable>"; }
  const ok = res.status() === 200;
  findings.add({ flow, step, level: ok ? "INFO" : "ERROR", message: `${actionName} -> ${res.status()}`, url: url.toString(), status: res.status(), body: bodyText });
  return { res, body: bodyText, ok };
}

async function settle(page: Page, ms = 1500) { await page.waitForTimeout(ms); }

async function handleClerkAuth(page: Page): Promise<boolean> {
  await page.waitForTimeout(2000);
  const isGateVisible = (await page.locator("text=Sign in").count()) > 0 ||
    (await page.locator("text=Create account").count()) > 0 ||
    (await page.locator("text=Clerk Key Required").count()) > 0;
  if (!isGateVisible) return true;
  findings.add({ flow: "Auth", step: "clerk-gate", level: "WARN", message: "Clerk Sign In / Create Account gate is blocking the app. Test credentials required." });
  const signInBtn = page.getByRole("button", { name: "Sign in", exact: true });
  if ((await signInBtn.count()) > 0) { await signInBtn.first().click().catch(() => {}); await page.waitForTimeout(1000); }
  return false;
}
test.describe("Tradezzz E2E QA — Desktop (1440x900)", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("Flow 1 — Overview (/)", async ({ page, request }) => {
    const flow = "Flow 1 — Overview";
    attachListeners(page, flow);
    await page.goto("/");
    await settle(page);
    const titleOk = (await page.locator("text=YOUR TRADING WORKSPACE").count()) > 0;
    const badgeOk = (await page.locator("text=Asia/Kolkata").count()) > 0;
    const capitalOk = (await page.locator("text=Allocated capital").count()) > 0;
    const maxLossOk = (await page.locator("text=Max daily loss").count()) > 0;
    const modeOk = (await page.locator("text=Mode B").count()) > 0;
    const signalsOk = (await page.locator("text=Recent signals").count()) > 0;
    const quickStartOk = (await page.locator("text=3 steps to get started").count()) > 0;
    const allOk = titleOk && badgeOk && capitalOk && maxLossOk && modeOk && signalsOk && quickStartOk;
    const ms = await getAction(request, "get-market-status", {}, flow, "get-market-status API");
    findings.add({ flow, step: "assertions", level: allOk ? "INFO" : "ERROR", message: `Overview: title=${titleOk} badge=${badgeOk} capital=${capitalOk} maxLoss=${maxLossOk} mode=${modeOk} signals=${signalsOk} quickStart=${quickStartOk}` });
    expect(allOk).toBe(true);
    expect(ms.ok).toBe(true);
  });

  test("Flow 2 — Onboarding & Risk (/account-settings)", async ({ page, request }) => {
    const flow = "Flow 2 — Onboarding & Risk";
    attachListeners(page, flow);
    await page.goto("/account-settings");
    await settle(page);
    await page.getByLabel(/Full name/i).fill("QA Test User").catch(() => {});
    await page.getByLabel(/Phone/i).fill("+91 9999999999").catch(() => {});
    await page.getByLabel(/Trading experience/i).selectOption("BEGINNER").catch(() => {});
    await page.getByLabel(/Primary trading style/i).selectOption("INTRADAY").catch(() => {});
    await page.getByLabel(/Risk tolerance/i).selectOption("MODERATE").catch(() => {});
    await page.getByLabel(/Allocated capital/i).fill("10000").catch(() => {});
    await page.getByLabel(/Max daily loss/i).fill("2000").catch(() => {});
    await page.getByLabel(/Max risk per trade/i).fill("1").catch(() => {});
    await page.getByLabel(/Max simultaneous positions/i).fill("5").catch(() => {});
    await page.getByRole("button", { name: "NSE Cash Equity", exact: true }).click().catch(() => {});
    await page.getByRole("button", { name: "NIFTY 50", exact: true }).click().catch(() => {});
    await page.getByLabel(/I accept the Tradezzz Terms & Conditions/i).check().catch(() => {});
    await page.getByLabel(/I acknowledge the Indian equity & algorithmic trading Risk Disclosure/i).check().catch(() => {});
    await page.getByRole("button", { name: /Save onboarding & limits/ }).click().catch(() => {});
    await settle(page, 2000);
    const saveRes = await postAction(request, "save-onboarding-profile", {
      fullName: "QA Test User", phone: "+91 9999999999", country: "IN", timezone: "Asia/Kolkata",
      experienceLevel: "BEGINNER", tradingStyle: "INTRADAY", riskTolerance: "MODERATE",
      capitalAllocatedInr: 10000, maxDailyLossInr: 2000, maxRiskPerTradePct: 1,
      maxSimultaneousPositions: 5, preferredSegments: ["NSE_EQ", "NIFTY50"],
      notificationPrefs: { inApp: true, email: true, telegram: false, push: false },
      acceptTerms: true, acceptRiskDisclosure: true,
    }, flow, "save-onboarding-profile API");
    findings.add({ flow, step: "api-check", level: saveRes.ok ? "INFO" : "ERROR", message: `save-onboarding-profile -> ${saveRes.res.status()}`, url: `${BASE_URL}/_agent-native/actions/save-onboarding-profile`, status: saveRes.res.status(), body: saveRes.body });
    expect(saveRes.ok).toBe(true);
  });
  test("Flow 3 — Market Scanner (/market-scanner)", async ({ page, request }) => {
    const flow = "Flow 3 — Market Scanner";
    attachListeners(page, flow);
    await page.goto("/market-scanner");
    await settle(page);
    const pageLoaded = (await page.locator("text=INSTRUMENT REGISTRY & SCANNER").count()) > 0;
    findings.add({ flow, step: "page-load", level: pageLoaded ? "INFO" : "ERROR", message: `Market Scanner page loaded: ${pageLoaded}` });
    const seedRes = await postAction(request, "seed-nse-instruments", {}, flow, "seed-nse-instruments API");
    expect(seedRes.ok).toBe(true);
    const scanRes = await postAction(request, "run-market-scanner", { timeframe: "1d", limit: 30 }, flow, "run-market-scanner API");
    expect(scanRes.ok).toBe(true);
    const instrumentsCount = await page.locator("table tbody tr").count();
    findings.add({ flow, step: "ui-check", level: instrumentsCount > 0 ? "INFO" : "WARN", message: `Instruments rendered: ${instrumentsCount}` });
  });

  test("Flow 4 — Trading Signals & Stock Details", async ({ page, request }) => {
    const flow = "Flow 4 — Trading Signals & Stock Details";
    attachListeners(page, flow);
    await page.goto("/trading-signals");
    await settle(page);
    const signalsPageOk = (await page.locator("text=QUANTITATIVE DECISION ENGINE").count()) > 0;
    findings.add({ flow, step: "signals-page", level: signalsPageOk ? "INFO" : "ERROR", message: `Trading Signals page loaded: ${signalsPageOk}` });
    const importRes = await postAction(request, "import-historical-candles", {
      instrumentId: "test-instrument-id", timeframe: "1d", dataStatus: "SIMULATED", source: "QA_TEST",
      candles: [{ timestampUtc: "2026-01-01T00:00:00.000Z", open: 100, high: 105, low: 99, close: 104, volume: 1000 }],
    }, flow, "import-historical-candles API");
    const analyzeRes = await postAction(request, "analyze-instrument", { instrumentId: "test-instrument-id", timeframe: "1d", userHoldsInstrument: false }, flow, "analyze-instrument API");
    await page.goto("/stock-details?instrumentId=test-instrument-id");
    await settle(page);
    const detailsPageOk = (await page.locator("text=STOCK DETAILS & OHLCV HISTORY").count()) > 0;
    findings.add({ flow, step: "stock-details-page", level: detailsPageOk ? "INFO" : "ERROR", message: `Stock Details page loaded: ${detailsPageOk}` });
    const candlesRes = await getAction(request, "get-instrument-candles", { instrumentId: "test-instrument-id", timeframe: "1d", limit: "100" }, flow, "get-instrument-candles API");
    expect(signalsPageOk).toBe(true);
    expect(detailsPageOk).toBe(true);
  });

  test("Flow 5 — Backtesting (/backtesting)", async ({ page, request }) => {
    const flow = "Flow 5 — Backtesting";
    attachListeners(page, flow);
    await page.goto("/backtesting");
    await settle(page);
    const pageOk = (await page.locator("text=ZERO-LOOKAHEAD VALIDATION").count()) > 0;
    findings.add({ flow, step: "page-load", level: pageOk ? "INFO" : "ERROR", message: `Backtesting page loaded: ${pageOk}` });
    const backtestRes = await postAction(request, "run-backtest", {
      instrumentId: "test-instrument-id", strategyName: "TREND_EMA_ADX", timeframe: "1d", initialCapitalInr: 100000, slippageBps: 10,
    }, flow, "run-backtest API");
    expect(pageOk).toBe(true);
  });
  test("Flow 6 — Paper Trading & Portfolio", async ({ page, request }) => {
    const flow = "Flow 6 — Paper Trading & Portfolio";
    attachListeners(page, flow);
    await page.goto("/paper-trading");
    await settle(page);
    const paperPageOk = (await page.locator("text=ISOLATED PAPER TRADING").count()) > 0;
    findings.add({ flow, step: "paper-page", level: paperPageOk ? "INFO" : "ERROR", message: `Paper Trading page loaded: ${paperPageOk}` });
    const initRes = await postAction(request, "init-paper-account", { startingCapitalInr: 100000 }, flow, "init-paper-account API");
    expect(initRes.ok).toBe(true);
    const portfolioRes = await getAction(request, "get-paper-portfolio", {}, flow, "get-paper-portfolio API");
    expect(portfolioRes.ok).toBe(true);
    await page.goto("/portfolio");
    await settle(page);
    const portfolioPageOk = (await page.locator("text=PORTFOLIO INTELLIGENCE").count()) > 0;
    findings.add({ flow, step: "portfolio-page", level: portfolioPageOk ? "INFO" : "ERROR", message: `Portfolio page loaded: ${portfolioPageOk}` });
    const intelRes = await getAction(request, "get-portfolio-intelligence", {}, flow, "get-portfolio-intelligence API");
    expect(intelRes.ok).toBe(true);
    expect(paperPageOk).toBe(true);
    expect(portfolioPageOk).toBe(true);
  });

  test("Flow 7 — AI Mentor (/mentor)", async ({ page, request }) => {
    const flow = "Flow 7 — AI Mentor";
    attachListeners(page, flow);
    await page.goto("/mentor");
    await settle(page);
    const pageOk = (await page.locator("text=PERSONAL TRADING MENTOR").count()) > 0;
    findings.add({ flow, step: "page-load", level: pageOk ? "INFO" : "ERROR", message: `AI Mentor page loaded: ${pageOk}` });
    const mentorRes = await postAction(request, "ask-mentor", { question: "What is a good risk per trade for a beginner?" }, flow, "ask-mentor API");
    expect(pageOk).toBe(true);
  });

  test("Flow 8 — Broker Connections (/broker-connections)", async ({ page, request }) => {
    const flow = "Flow 8 — Broker Connections";
    attachListeners(page, flow);
    await page.goto("/broker-connections");
    await settle(page);
    const pageOk = (await page.locator("text=OFFICIAL BROKER OAUTH").count()) > 0;
    findings.add({ flow, step: "page-load", level: pageOk ? "INFO" : "ERROR", message: `Broker Connections page loaded: ${pageOk}` });
    const zerodhaOk = (await page.locator("text=Zerodha Kite").count()) > 0;
    const upstoxOk = (await page.locator("text=Upstox").count()) > 0;
    const angelOk = (await page.locator("text=Angel One").count()) > 0;
    const dhanOk = (await page.locator("text=Dhan").count()) > 0;
    const listRes = await getAction(request, "list-broker-connections", {}, flow, "list-broker-connections API");
    expect(listRes.ok).toBe(true);
    const oauthRes = await postAction(request, "connect-broker-oauth", { brokerCode: "ZERODHA_KITE" }, flow, "connect-broker-oauth API");
    const isMissingKey = oauthRes.body.includes("BROKER_APP_KEY_MISSING");
    const hasUrl = oauthRes.body.includes("authorizeUrl");
    findings.add({ flow, step: "oauth-check", level: (isMissingKey || hasUrl) && oauthRes.res.status() !== 500 ? "INFO" : "ERROR", message: `OAuth: missingKey=${isMissingKey} hasUrl=${hasUrl} status=${oauthRes.res.status()}`, url: `${BASE_URL}/_agent-native/actions/connect-broker-oauth`, status: oauthRes.res.status(), body: oauthRes.body });
    expect(pageOk).toBe(true);
    expect(zerodhaOk).toBe(true);
    expect(upstoxOk).toBe(true);
    expect(angelOk).toBe(true);
    expect(dhanOk).toBe(true);
    expect(oauthRes.res.status()).not.toBe(500);
  });
  test("Flow 9 — Automated Trading (/automated-trading)", async ({ page, request }) => {
    const flow = "Flow 9 — Automated Trading";
    attachListeners(page, flow);
    await page.goto("/automated-trading");
    await settle(page);
    const pageOk = (await page.locator("text=EXECUTION & SAFETY CONTROLS").count()) > 0;
    findings.add({ flow, step: "page-load", level: pageOk ? "INFO" : "ERROR", message: `Automated Trading page loaded: ${pageOk}` });
    const controlsRes = await getAction(request, "get-execution-controls", {}, flow, "get-execution-controls API");
    expect(controlsRes.ok).toBe(true);
    const killOnRes = await postAction(request, "toggle-kill-switch", { active: true }, flow, "toggle-kill-switch ON API");
    expect(killOnRes.ok).toBe(true);
    const killOffRes = await postAction(request, "toggle-kill-switch", { active: false }, flow, "toggle-kill-switch OFF API");
    expect(killOffRes.ok).toBe(true);
    const modeRes = await postAction(request, "set-execution-mode", {
      targetMode: "AUTOMATED", explicitConsent: true, algoEmpanelmentVerified: false, staticIpVerified: false,
    }, flow, "set-execution-mode AUTOMATED API");
    const isBlocked = modeRes.body.includes("COMPLIANCE_GATE_BLOCKED") || modeRes.res.status() === 403;
    findings.add({ flow, step: "mode-switch-guard", level: isBlocked ? "INFO" : "WARN", message: `Mode C switch guard: blocked=${isBlocked} status=${modeRes.res.status()}`, url: `${BASE_URL}/_agent-native/actions/set-execution-mode`, status: modeRes.res.status(), body: modeRes.body });
    expect(pageOk).toBe(true);
  });

  test("Flow 10 — Secondary Pages (/notifications, /billing, /admin)", async ({ page, request }) => {
    const flow = "Flow 10 — Secondary Pages";
    attachListeners(page, flow);
    await page.goto("/notifications");
    await settle(page);
    const notifPageOk = (await page.locator("text=ALERTS & OPPORTUNITIES").count()) > 0;
    findings.add({ flow, step: "notifications-page", level: notifPageOk ? "INFO" : "ERROR", message: `Notifications page loaded: ${notifPageOk}` });
    const listNotifRes = await getAction(request, "list-notifications", { limit: "30" }, flow, "list-notifications API");
    expect(listNotifRes.ok).toBe(true);
    await page.goto("/billing");
    await settle(page);
    const billingPageOk = (await page.locator("text=Subscription & billing").count()) > 0;
    findings.add({ flow, step: "billing-page", level: billingPageOk ? "INFO" : "ERROR", message: `Billing page loaded: ${billingPageOk}` });
    const subRes = await getAction(request, "get-subscription", {}, flow, "get-subscription API");
    expect(subRes.ok).toBe(true);
    await page.goto("/admin");
    await settle(page);
    const adminPageOk = (await page.locator("text=OPERATIONS, AUDIT & COMPLIANCE").count()) > 0;
    findings.add({ flow, step: "admin-page", level: adminPageOk ? "INFO" : "ERROR", message: `Admin page loaded: ${adminPageOk}` });
    const adminRes = await getAction(request, "get-admin-overview", { limit: "30" }, flow, "get-admin-overview API");
    expect(adminRes.ok).toBe(true);
    expect(notifPageOk).toBe(true);
    expect(billingPageOk).toBe(true);
    expect(adminPageOk).toBe(true);
  });
});

test.describe("Tradezzz E2E QA — Mobile (390x844)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("Mobile — Overview and key routes load without 500", async ({ page, request }) => {
    const flow = "Mobile — Overview";
    attachListeners(page, flow);
    await page.goto("/");
    await settle(page);
    const loaded = (await page.locator("text=YOUR TRADING WORKSPACE").count()) > 0;
    findings.add({ flow, step: "mobile-load", level: loaded ? "INFO" : "ERROR", message: `Mobile home loaded: ${loaded}` });
    expect(loaded).toBe(true);
    const ms = await getAction(request, "get-market-status", {}, flow, "mobile get-market-status");
    expect(ms.ok).toBe(true);
  });
});
