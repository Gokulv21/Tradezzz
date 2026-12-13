import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { readAppSecret } from "@agent-native/core/secrets";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";
import { getBrokerAdapter } from "../server/lib/brokers/registry.js";

export default defineAction({
  description:
    "Initiate an official read-only OAuth connection flow for a supported Indian broker. Never collects passwords, PINs, or TOTP secrets.",
  schema: z.object({
    brokerCode: z
      .enum(["ZERODHA_KITE", "UPSTOX", "ANGEL_ONE", "DHAN"])
      .describe("Target Indian broker code"),
  }),
  run: async ({ brokerCode }) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });

    const adapter = getBrokerAdapter(brokerCode);
    if (!adapter) {
      fail("Unsupported broker code", { statusCode: 404 });
    }

    const orgId = getRequestOrgId();
    const secret = await readAppSecret({
      key: adapter.requiredSecretKey,
      scope: "user",
      scopeId: ownerEmail,
    });

    if (!secret?.value) {
      fail(
        `${adapter.name} OAuth client key (${adapter.requiredSecretKey}) is not configured in workspace secrets yet. Add ${adapter.requiredSecretKey} in Secrets/Settings before connecting.`,
        { errorCode: "BROKER_APP_KEY_MISSING", statusCode: 400 },
      );
    }

    const now = new Date().toISOString();
    const db = getDb();
    await db.insert(schema.auditLogs).values({
      id: crypto.randomUUID(),
      ownerEmail,
      orgId,
      action: "BROKER_OAUTH_INITIATED",
      entityType: "broker_connection",
      entityId: brokerCode,
      metadataJson: JSON.stringify({
        brokerCode,
        permissionScope: "READ_ONLY",
      }),
      createdAt: now,
    });

    const authorizeUrl = `${adapter.oauthAuthorizeBaseUrl}?api_key=${encodeURIComponent(secret.value)}`;
    return {
      brokerCode,
      permissionScope: "READ_ONLY",
      authorizeUrl,
    };
  },
});
