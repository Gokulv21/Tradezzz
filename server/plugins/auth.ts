import { createAuthPlugin } from "@agent-native/core/server";
import { resolveClerkSessionFromEvent } from "../lib/clerk-session";

export default createAuthPlugin({
  rootAuth: false,
  publicPaths: [
    "/",
    "/charts",
    "/overview",
    "/market-scanner",
    "/stock-details",
    "/trading-signals",
    "/backtesting",
    "/paper-trading",
    "/portfolio",
    "/broker-connections",
    "/automated-trading",
    "/mentor",
    "/notifications",
    "/billing",
    "/admin",
    "/account-settings",
    "/risk-management",
  ],
  getAdditionalSession: resolveClerkSessionFromEvent,
  getAdditionalBrowserSession: resolveClerkSessionFromEvent,
  trustCustomEmailVerification: true,
});
