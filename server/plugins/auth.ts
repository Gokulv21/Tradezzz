import { createAuthPlugin } from "@agent-native/core/server";
import { resolveClerkSessionFromEvent } from "../lib/clerk-session";

export default createAuthPlugin({
  rootAuth: false,
  getAdditionalSession: resolveClerkSessionFromEvent,
  getAdditionalBrowserSession: resolveClerkSessionFromEvent,
  trustCustomEmailVerification: true,
});
