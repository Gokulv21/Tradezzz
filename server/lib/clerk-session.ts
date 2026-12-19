import {
  createPublicKey,
  createVerify,
  type JsonWebKey as CryptoJsonWebKey,
} from "node:crypto";
import type { AuthSession } from "@agent-native/core/server";
import { getCookie, type H3Event } from "h3";

interface JwkKey {
  kid: string;
  kty: string;
  n?: string;
  e?: string;
}

const jwksCache = new Map<string, { keys: JwkKey[]; fetchedAt: number }>();
const JWKS_TTL_MS = 10 * 60 * 1000;

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, "base64");
}

async function getJwksForIssuer(issuer: string): Promise<JwkKey[]> {
  const cached = jwksCache.get(issuer);
  if (cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS) {
    return cached.keys;
  }
  const res = await fetch(`${issuer}/.well-known/jwks.json`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Clerk JWKS (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  jwksCache.set(issuer, { keys, fetchedAt: Date.now() });
  return keys;
}

function isAllowedClerkIssuer(iss: string): boolean {
  try {
    const url = new URL(iss);
    return (
      url.protocol === "https:" &&
      (url.hostname.endsWith(".clerk.accounts.dev") ||
        url.hostname.startsWith("clerk."))
    );
  } catch {
    return false;
  }
}

/**
 * Verifies Clerk's `__session` RS256 JWT cookie and maps it to an AuthSession
 * for @agent-native/core's getAdditionalSession / getAdditionalBrowserSession.
 */
export async function resolveClerkSessionFromEvent(
  event: H3Event,
): Promise<AuthSession | null> {
  const token = getCookie(event, "__session");
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts as [string, string, string];
  let header: { alg?: string; kid?: string };
  let payload: {
    sub?: string;
    iss?: string;
    exp?: number;
    nbf?: number;
    email?: string;
    name?: string;
  };

  try {
    header = JSON.parse(decodeBase64Url(headerB64).toString("utf8"));
    payload = JSON.parse(decodeBase64Url(payloadB64).toString("utf8"));
  } catch {
    return null;
  }

  if (header.alg !== "RS256" || !header.kid) return null;
  if (!payload.sub || !payload.iss || !isAllowedClerkIssuer(payload.iss)) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp === "number" && payload.exp + 30 < nowSec) return null;
  if (typeof payload.nbf === "number" && payload.nbf - 30 > nowSec) return null;

  try {
    const keys = await getJwksForIssuer(payload.iss.replace(/\/+$/, ""));
    const jwk = keys.find((k) => k.kid === header.kid && k.kty === "RSA");
    if (!jwk) return null;
    const pubKey = createPublicKey({
      key: jwk as unknown as CryptoJsonWebKey,
      format: "jwk",
    });
    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    if (!verifier.verify(pubKey, decodeBase64Url(sigB64))) return null;
  } catch {
    return null;
  }

  const email =
    typeof payload.email === "string" && payload.email.includes("@")
      ? payload.email
      : `${payload.sub}@clerk.user`;

  return {
    email,
    userId: payload.sub,
    authUserId: payload.sub,
    ...(typeof payload.name === "string" ? { name: payload.name } : {}),
    emailVerified: true,
  };
}
