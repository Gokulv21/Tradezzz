import { chromium } from "playwright";

const BASE_URL = "http://localhost:8080";
const findings = [];
let hasAuthenticatedSession = false;

function add(flow, step, level, message, url, status, body) {
  findings.push({ flow, step, level, message, url, status, body: body ? String(body).slice(0, 2000) : undefined });
  console.log(`[${level}] ${flow} > ${step}: ${message}`);
}

async function attachListeners(page, flow) {
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      const loc = msg.location();
      const unauthenticated401 = !hasAuthenticatedSession && /401/.test(msg.text());
      const level = msg.type() === "error" && !unauthenticated401 ? "ERROR" : "WARN";
      add(flow, "console", level, `${msg.text()} @ ${loc.url}:${loc.lineNumber}:${loc.columnNumber}`);
    }
  });
  page.on("pageerror", (err) => {
    add(flow, "pageerror", "ERROR", `Uncaught JS exception: ${err.message}`);
  });
  page.on("response", async (res) => {
    if (res.status() >= 400) {
      let body = "";
      try { body = await res.text(); } catch { body = "<unreadable>"; }
      const level = res.status() === 401 && !hasAuthenticatedSession ? "WARN" : "ERROR";
      add(flow, "network", level, `HTTP ${res.status()} on ${res.url()}`, res.url(), res.status(), body);
    }
  });
}

async function postAction(request, actionName, body, flow, step) {
  const url = `${BASE_URL}/_agent-native/actions/${actionName}`;
  const res = await request.post(url, { data: body, headers: { "Content-Type": "application/json" } });
  let bodyText = "";
  try { bodyText = await res.text(); } catch { bodyText = "<unreadable>"; }
  const ok = res.status() === 200;
  add(flow, step, ok ? "INFO" : "ERROR", `${actionName} -> ${res.status()}`, url, res.status(), bodyText);
  return { res, body: bodyText, ok };
}

async function getAction(request, actionName, params, flow, step) {
  const url = new URL(`${BASE_URL}/_agent-native/actions/${actionName}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await request.get(url.toString());
  let bodyText = "";
  try { bodyText = await res.text(); } catch { bodyText = "<unreadable>"; }
  const ok = res.status() === 200;
  add(flow, step, ok ? "INFO" : "ERROR", `${actionName} -> ${res.status()}`, url.toString(), res.status(), bodyText);
  return { res, body: bodyText, ok };
}

async function settle(page, ms = 1500) { await page.waitForTimeout(ms); }

async function handleClerkAuth(page) {
  await page.waitForTimeout(2000);
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  const counts = await Promise.all([
    page.getByText("Sign in", { exact: true }).count().catch(() => 0),
    page.getByText("Create account", { exact: true }).count().catch(() => 0),
    page.getByText("Clerk Key Required", { exact: true }).count().catch(() => 0),
  ]);
  const isGateVisible = counts.some((count) => count > 0);
  if (!isGateVisible) return true;
  add("Auth", "clerk-gate", "WARN", "Clerk Sign In / Create Account gate is blocking the app. Test credentials required.");
  return false;
}

async function runFlow(page, request, name, fn) {
  if (!hasAuthenticatedSession) {
    add(name, "skipped", "WARN", "Requires a signed-in Clerk test user; no test session is configured.");
    return;
  }
  add(name, "start", "INFO", `Starting flow: ${name}`);
  try {
    await fn(page, request);
    add(name, "complete", "INFO", `Flow completed: ${name}`);
  } catch (err) {
    add(name, "error", "ERROR", `Flow failed: ${err.message}`);
  }
}
(async () => {
  const browser = await chromium.launch({ headless: true, channel: "msedge" });
  const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const request = context.request;

  attachListeners(page, "Global");

  await page.goto(BASE_URL);
  await settle(page);
  const authenticated = await handleClerkAuth(page);
  hasAuthenticatedSession = authenticated;
  add("Auth", "check", authenticated ? "INFO" : "WARN", `Authenticated: ${authenticated}`);
  await runFlow(page, request, "Flow 1 — Overview", async (p, r) => {
    attachListeners(p, "Flow 1 — Overview");
    await p.goto("/");
    await settle(p);
    const titleOk = (await p.locator("text=YOUR TRADING WORKSPACE").count()) > 0;
    const badgeOk = (await p.locator("text=Asia/Kolkata").count()) > 0;
    const capitalOk = (await p.locator("text=Allocated capital").count()) > 0;
    const maxLossOk = (await p.locator("text=Max daily loss").count()) > 0;
    const modeOk = (await p.locator("text=Mode B").count()) > 0;
    const signalsOk = (await p.locator("text=Recent signals").count()) > 0;
    const quickStartOk = (await p.locator("text=3 steps to get started").count()) > 0;
    const allOk = titleOk && badgeOk && capitalOk && maxLossOk && modeOk && signalsOk && quickStartOk;
    const ms = await getAction(r, "get-market-status", {}, "Flow 1 — Overview", "get-market-status API");
    add("Flow 1 — Overview", "assertions", allOk ? "INFO" : "ERROR", `Overview: title=${titleOk} badge=${badgeOk} capital=${capitalOk} maxLoss=${maxLossOk} mode=${modeOk} signals=${signalsOk} quickStart=${quickStartOk}`);
  });

  await runFlow(page, request, "Flow 2 — Onboarding & Risk", async (p, r) => {
    attachListeners(p, "Flow 2 — Onboarding & Risk");
    await p.goto("/account-settings");
    await settle(p);
    await p.getByLabel(/Full name/i).fill("QA Test User").catch(() => {});
    await p.getByLabel(/Phone/i).fill("+91 9999999999").catch(() => {});
    await p.getByLabel(/Trading experience/i).selectOption("BEGINNER").catch(() => {});
    await p.getByLabel(/Primary trading style/i).selectOption("INTRADAY").catch(() => {});
    await p.getByLabel(/Risk tolerance/i).selectOption("MODERATE").catch(() => {});
    await p.getByLabel(/Allocated capital/i).fill("10000").catch(() => {});
    await p.getByLabel(/Max daily loss/i).fill("2000").catch(() => {});
    await p.getByLabel(/Max risk per trade/i).fill("1").catch(() => {});
    await p.getByLabel(/Max simultaneous positions/i).fill("5").catch(() => {});
    await p.getByRole("button", { name: "NSE Cash Equity", exact: true }).click().catch(() => {});
    await p.getByRole("button", { name: "NIFTY 50", exact: true }).click().catch(() => {});
    await p.getByLabel(/I accept the Tradezzz Terms & Conditions/i).check().catch(() => {});
    await p.getByLabel(/I acknowledge the Indian equity & algorithmic trading Risk Disclosure/i).check().catch(() => {});
    await p.getByRole("button", { name: /Save onboarding & limits/ }).click().catch(() => {});
    await settle(p, 2000);
    await postAction(r, "save-onboarding-profile", {
      fullName: "QA Test User", phone: "+91 9999999999", country: "IN", timezone: "Asia/Kolkata",
      experienceLevel: "BEGINNER", tradingStyle: "INTRADAY", riskTolerance: "MODERATE",
      capitalAllocatedInr: 10000, maxDailyLossInr: 2000, maxRiskPerTradePct: 1,
      maxSimultaneousPositions: 5, preferredSegments: ["NSE_EQ", "NIFTY50"],
      notificationPrefs: { inApp: true, email: true, telegram: false, push: false },
      acceptTerms: true, acceptRiskDisclosure: true,
    }, "Flow 2 — Onboarding & Risk", "save-onboarding-profile API");
  });
  await runFlow(page, request, "Flow 3 — Market Scanner", async (p, r) => {
    attachListeners(p, "Flow 3 — Market Scanner");
    await p.goto("/market-scanner");
    await settle(p);
    const pageLoaded = (await p.locator("text=INSTRUMENT REGISTRY & SCANNER").count()) > 0;
    add("Flow 3 — Market Scanner", "page-load", pageLoaded ? "INFO" : "ERROR", `Market Scanner page loaded: ${pageLoaded}`);
    const seedRes = await postAction(r, "seed-nse-instruments", {}, "Flow 3 — Market Scanner", "seed-nse-instruments API");
    const scanRes = await postAction(r, "run-market-scanner", { timeframe: "1d", limit: 30 }, "Flow 3 — Market Scanner", "run-market-scanner API");
    const instrumentsCount = await p.locator("table tbody tr").count();
    add("Flow 3 — Market Scanner", "ui-check", instrumentsCount > 0 ? "INFO" : "WARN", `Instruments rendered: ${instrumentsCount}`);
  });

  await runFlow(page, request, "Flow 4 — Trading Signals & Stock Details", async (p, r) => {
    attachListeners(p, "Flow 4 — Trading Signals & Stock Details");
    await p.goto("/trading-signals");
    await settle(p);
    const signalsPageOk = (await p.locator("text=QUANTITATIVE DECISION ENGINE").count()) > 0;
    add("Flow 4 — Trading Signals & Stock Details", "signals-page", signalsPageOk ? "INFO" : "ERROR", `Trading Signals page loaded: ${signalsPageOk}`);
    await postAction(r, "import-historical-candles", {
      instrumentId: "test-instrument-id", timeframe: "1d", dataStatus: "SIMULATED", source: "QA_TEST",
      candles: [{ timestampUtc: "2026-01-01T00:00:00.000Z", open: 100, high: 105, low: 99, close: 104, volume: 1000 }],
    }, "Flow 4 — Trading Signals & Stock Details", "import-historical-candles API");
    await postAction(r, "analyze-instrument", { instrumentId: "test-instrument-id", timeframe: "1d", userHoldsInstrument: false }, "Flow 4 — Trading Signals & Stock Details", "analyze-instrument API");
    await p.goto("/stock-details?instrumentId=test-instrument-id");
    await settle(p);
    const detailsPageOk = (await p.locator("text=STOCK DETAILS & OHLCV HISTORY").count()) > 0;
    add("Flow 4 — Trading Signals & Stock Details", "stock-details-page", detailsPageOk ? "INFO" : "ERROR", `Stock Details page loaded: ${detailsPageOk}`);
    await getAction(r, "get-instrument-candles", { instrumentId: "test-instrument-id", timeframe: "1d", limit: "100" }, "Flow 4 — Trading Signals & Stock Details", "get-instrument-candles API");
  });

  await runFlow(page, request, "Flow 5 — Backtesting", async (p, r) => {
    attachListeners(p, "Flow 5 — Backtesting");
    await p.goto("/backtesting");
    await settle(p);
    const pageOk = (await p.locator("text=ZERO-LOOKAHEAD VALIDATION").count()) > 0;
    add("Flow 5 — Backtesting", "page-load", pageOk ? "INFO" : "ERROR", `Backtesting page loaded: ${pageOk}`);
    await postAction(r, "run-backtest", {
      instrumentId: "test-instrument-id", strategyName: "TREND_EMA_ADX", timeframe: "1d", initialCapitalInr: 100000, slippageBps: 10,
    }, "Flow 5 — Backtesting", "run-backtest API");
  });
  await runFlow(page, request, "Flow 6 — Paper Trading & Portfolio", async (p, r) => {
    attachListeners(p, "Flow 6 — Paper Trading & Portfolio");
    await p.goto("/paper-trading");
    await settle(p);
    const paperPageOk = (await p.locator("text=ISOLATED PAPER TRADING").count()) > 0;
    add("Flow 6 — Paper Trading & Portfolio", "paper-page", paperPageOk ? "INFO" : "ERROR", `Paper Trading page loaded: ${paperPageOk}`);
    const initRes = await postAction(r, "init-paper-account", { startingCapitalInr: 100000 }, "Flow 6 — Paper Trading & Portfolio", "init-paper-account API");
    const portfolioRes = await getAction(r, "get-paper-portfolio", {}, "Flow 6 — Paper Trading & Portfolio", "get-paper-portfolio API");
    await p.goto("/portfolio");
    await settle(p);
    const portfolioPageOk = (await p.locator("text=PORTFOLIO INTELLIGENCE").count()) > 0;
    add("Flow 6 — Paper Trading & Portfolio", "portfolio-page", portfolioPageOk ? "INFO" : "ERROR", `Portfolio page loaded: ${portfolioPageOk}`);
    await getAction(r, "get-portfolio-intelligence", {}, "Flow 6 — Paper Trading & Portfolio", "get-portfolio-intelligence API");
  });

  await runFlow(page, request, "Flow 7 — AI Mentor", async (p, r) => {
    attachListeners(p, "Flow 7 — AI Mentor");
    await p.goto("/mentor");
    await settle(p);
    const pageOk = (await p.locator("text=PERSONAL TRADING MENTOR").count()) > 0;
    add("Flow 7 — AI Mentor", "page-load", pageOk ? "INFO" : "ERROR", `AI Mentor page loaded: ${pageOk}`);
    await postAction(r, "ask-mentor", { question: "What is a good risk per trade for a beginner?" }, "Flow 7 — AI Mentor", "ask-mentor API");
  });

  await runFlow(page, request, "Flow 8 — Broker Connections", async (p, r) => {
    attachListeners(p, "Flow 8 — Broker Connections");
    await p.goto("/broker-connections");
    await settle(p);
    const pageOk = (await p.locator("text=OFFICIAL BROKER OAUTH").count()) > 0;
    add("Flow 8 — Broker Connections", "page-load", pageOk ? "INFO" : "ERROR", `Broker Connections page loaded: ${pageOk}`);
    const zerodhaOk = (await p.locator("text=Zerodha Kite").count()) > 0;
    const upstoxOk = (await p.locator("text=Upstox").count()) > 0;
    const angelOk = (await p.locator("text=Angel One").count()) > 0;
    const dhanOk = (await p.locator("text=Dhan").count()) > 0;
    await getAction(r, "list-broker-connections", {}, "Flow 8 — Broker Connections", "list-broker-connections API");
    const oauthRes = await postAction(r, "connect-broker-oauth", { brokerCode: "ZERODHA_KITE" }, "Flow 8 — Broker Connections", "connect-broker-oauth API");
    const isMissingKey = oauthRes.body.includes("BROKER_APP_KEY_MISSING");
    const hasUrl = oauthRes.body.includes("authorizeUrl");
    add("Flow 8 — Broker Connections", "oauth-check", (isMissingKey || hasUrl) && oauthRes.res.status() !== 500 ? "INFO" : "ERROR", `OAuth: missingKey=${isMissingKey} hasUrl=${hasUrl} status=${oauthRes.res.status()}`, `${BASE_URL}/_agent-native/actions/connect-broker-oauth`, oauthRes.res.status(), oauthRes.body);
  });

  await runFlow(page, request, "Flow 9 — Automated Trading", async (p, r) => {
    attachListeners(p, "Flow 9 — Automated Trading");
    await p.goto("/automated-trading");
    await settle(p);
    const pageOk = (await p.locator("text=EXECUTION & SAFETY CONTROLS").count()) > 0;
    add("Flow 9 — Automated Trading", "page-load", pageOk ? "INFO" : "ERROR", `Automated Trading page loaded: ${pageOk}`);
    await getAction(r, "get-execution-controls", {}, "Flow 9 — Automated Trading", "get-execution-controls API");
    await postAction(r, "toggle-kill-switch", { active: true }, "Flow 9 — Automated Trading", "toggle-kill-switch ON API");
    await postAction(r, "toggle-kill-switch", { active: false }, "Flow 9 — Automated Trading", "toggle-kill-switch OFF API");
    const modeRes = await postAction(r, "set-execution-mode", {
      targetMode: "AUTOMATED", explicitConsent: true, algoEmpanelmentVerified: false, staticIpVerified: false,
    }, "Flow 9 — Automated Trading", "set-execution-mode AUTOMATED API");
    const isBlocked = modeRes.body.includes("COMPLIANCE_GATE_BLOCKED") || modeRes.res.status() === 403;
    add("Flow 9 — Automated Trading", "mode-switch-guard", isBlocked ? "INFO" : "WARN", `Mode C switch guard: blocked=${isBlocked} status=${modeRes.res.status()}`, `${BASE_URL}/_agent-native/actions/set-execution-mode`, modeRes.res.status(), modeRes.body);
  });

  await runFlow(page, request, "Flow 10 — Secondary Pages", async (p, r) => {
    attachListeners(p, "Flow 10 — Secondary Pages");
    await p.goto("/notifications");
    await settle(p);
    const notifPageOk = (await p.locator("text=ALERTS & OPPORTUNITIES").count()) > 0;
    add("Flow 10 — Secondary Pages", "notifications-page", notifPageOk ? "INFO" : "ERROR", `Notifications page loaded: ${notifPageOk}`);
    await getAction(r, "list-notifications", { limit: "30" }, "Flow 10 — Secondary Pages", "list-notifications API");
    await p.goto("/billing");
    await settle(p);
    const billingPageOk = (await p.locator("text=Subscription & billing").count()) > 0;
    add("Flow 10 — Secondary Pages", "billing-page", billingPageOk ? "INFO" : "ERROR", `Billing page loaded: ${billingPageOk}`);
    await getAction(r, "get-subscription", {}, "Flow 10 — Secondary Pages", "get-subscription API");
    await p.goto("/admin");
    await settle(p);
    const adminPageOk = (await p.locator("text=OPERATIONS, AUDIT & COMPLIANCE").count()) > 0;
    add("Flow 10 — Secondary Pages", "admin-page", adminPageOk ? "INFO" : "ERROR", `Admin page loaded: ${adminPageOk}`);
    await getAction(r, "get-admin-overview", { limit: "30" }, "Flow 10 — Secondary Pages", "get-admin-overview API");
  });
  const mobileContext = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 390, height: 844 } });
  const mobilePage = await mobileContext.newPage();
  const mobileRequest = mobileContext.request;
  attachListeners(mobilePage, "Mobile — Overview");
  await runFlow(mobilePage, mobileRequest, "Mobile — Overview", async (p, r) => {
    await p.goto("/");
    await settle(p);
    const loaded = (await p.locator("text=YOUR TRADING WORKSPACE").count()) > 0;
    add("Mobile — Overview", "mobile-load", loaded ? "INFO" : "ERROR", `Mobile home loaded: ${loaded}`);
    await getAction(r, "get-market-status", {}, "Mobile — Overview", "mobile get-market-status");
  });

  await browser.close();

  const errors = findings.filter(f => f.level === "ERROR");
  const warns = findings.filter(f => f.level === "WARN");
  const infos = findings.filter(f => f.level === "INFO");

  console.log("\n" + "=".repeat(70));
  console.log("TRADEZZZ E2E QA REPORT");
  console.log("=".repeat(70));
  console.log(`\nSUMMARY:`);
  console.log(`  Total findings: ${findings.length}`);
  console.log(`  ERRORS: ${errors.length}`);
  console.log(`  WARNINGS: ${warns.length}`);
  console.log(`  INFO: ${infos.length}`);

  console.log(`\n--- ERRORS ---`);
  errors.forEach((e, i) => {
    console.log(`${i + 1}. [${e.flow}] ${e.step}: ${e.message}`);
    if (e.url) console.log(`   URL: ${e.url}`);
    if (e.status) console.log(`   Status: ${e.status}`);
    if (e.body) console.log(`   Body: ${e.body}`);
  });

  console.log(`\n--- WARNINGS ---`);
  warns.forEach((e, i) => {
    console.log(`${i + 1}. [${e.flow}] ${e.step}: ${e.message}`);
    if (e.url) console.log(`   URL: ${e.url}`);
    if (e.status) console.log(`   Status: ${e.status}`);
    if (e.body) console.log(`   Body: ${e.body}`);
  });

  console.log(`\n--- PER-FLOW PASS/FAIL ---`);
  const flows = [...new Set(findings.map(f => f.flow))];
  flows.forEach(flow => {
    const flowErrors = findings.filter(f => f.flow === flow && f.level === "ERROR");
    const status = flowErrors.length > 0 ? "FAIL" : "PASS";
    console.log(`  ${status}: ${flow} (${flowErrors.length} error(s))`);
  });

  console.log(`\n--- CLIENT-SIDE ERRORS / EXCEPTIONS ---`);
  const clientErrors = findings.filter(f => f.step === "console" || f.step === "pageerror");
  if (clientErrors.length === 0) {
    console.log("  None captured.");
  } else {
    clientErrors.forEach(e => console.log(`  [${e.flow}] ${e.message}`));
  }

  console.log(`\n--- FAILED NETWORK RESPONSES (4xx/5xx) ---`);
  const failedNet = findings.filter(f => f.step === "network");
  if (failedNet.length === 0) {
    console.log("  None captured.");
  } else {
    failedNet.forEach(e => {
      console.log(`  [${e.flow}] ${e.message} (URL: ${e.url})`);
      if (e.body) console.log(`    Body: ${e.body.slice(0, 500)}`);
    });
  }

  console.log("\n" + "=".repeat(70));
  console.log("QA REPORT COMPLETE");
  console.log("=".repeat(70));
  if (errors.length > 0 || findings.some((finding) => finding.step === "skipped")) {
    process.exitCode = 1;
  }
})();
