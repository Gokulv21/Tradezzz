export type BrokerCode =
  | "ZERODHA_KITE"
  | "UPSTOX"
  | "ANGEL_ONE"
  | "DHAN";

export interface BrokerAdapterCapabilities {
  code: BrokerCode;
  name: string;
  authType: "OFFICIAL_OAUTH";
  supportsReadOnlySync: boolean;
  supportsOrderPlacement: boolean;
  requiresStaticIpForAlgo: boolean;
  tokenExpiryNote: string;
  rateLimitNote: string;
  requiredSecretKey: string;
  oauthAuthorizeBaseUrl: string;
}

export const INDIAN_BROKER_ADAPTERS: BrokerAdapterCapabilities[] = [
  {
    code: "ZERODHA_KITE",
    name: "Zerodha Kite Connect",
    authType: "OFFICIAL_OAUTH",
    supportsReadOnlySync: true,
    supportsOrderPlacement: true,
    requiresStaticIpForAlgo: true,
    tokenExpiryNote: "Daily expiry (~06:00 AM IST next trading day); requires fresh OAuth.",
    rateLimitNote: "3–10 req/s depending on endpoint; strict order rate limits.",
    requiredSecretKey: "KITE_API_KEY",
    oauthAuthorizeBaseUrl: "https://kite.zerodha.com/connect/login",
  },
  {
    code: "UPSTOX",
    name: "Upstox API v2",
    authType: "OFFICIAL_OAUTH",
    supportsReadOnlySync: true,
    supportsOrderPlacement: true,
    requiresStaticIpForAlgo: true,
    tokenExpiryNote: "Daily session expiry; OAuth 2.0 Authorization Code flow.",
    rateLimitNote: "Per-second and per-minute API throttling enforced.",
    requiredSecretKey: "UPSTOX_CLIENT_ID",
    oauthAuthorizeBaseUrl: "https://api.upstox.com/v2/login/authorization/dialog",
  },
  {
    code: "ANGEL_ONE",
    name: "Angel One SmartAPI",
    authType: "OFFICIAL_OAUTH",
    supportsReadOnlySync: true,
    supportsOrderPlacement: true,
    requiresStaticIpForAlgo: true,
    tokenExpiryNote: "JWT session expiry per trading day via publisher login.",
    rateLimitNote: "Strict per-second request limits on order & quote endpoints.",
    requiredSecretKey: "ANGEL_SMARTAPI_KEY",
    oauthAuthorizeBaseUrl: "https://smartapi.angelbroking.com/publisher-login",
  },
  {
    code: "DHAN",
    name: "DhanHQ API",
    authType: "OFFICIAL_OAUTH",
    supportsReadOnlySync: true,
    supportsOrderPlacement: true,
    requiresStaticIpForAlgo: true,
    tokenExpiryNote: "Partner OAuth / Access Token expiry per DhanHQ rules.",
    rateLimitNote: "Static IP whitelisting required for automated order APIs.",
    requiredSecretKey: "DHAN_CLIENT_ID",
    oauthAuthorizeBaseUrl: "https://auth.dhan.co",
  },
];

export function getBrokerAdapter(
  code: BrokerCode,
): BrokerAdapterCapabilities | undefined {
  return INDIAN_BROKER_ADAPTERS.find((b) => b.code === code);
}
