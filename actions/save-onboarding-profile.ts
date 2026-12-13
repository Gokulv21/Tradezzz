import { defineAction, fail } from "@agent-native/core/action";
import {
  getRequestOrgId,
  getRequestUserEmail,
} from "@agent-native/core/server/request-context";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "../server/db.js";

export default defineAction({
  description:
    "Save or update the user's onboarding profile, independent risk limits, and mandatory Terms + Risk Disclosure consents. Always keeps executionMode at USER_CONFIRMED by default.",
  schema: z.object({
    fullName: z.string().min(2).max(120).describe("User's full name"),
    phone: z.string().max(24).default("").describe("Optional Indian phone number"),
    country: z.string().default("IN").describe("ISO country code (IN)"),
    timezone: z
      .string()
      .default("Asia/Kolkata")
      .describe("IANA timezone (Asia/Kolkata)"),
    experienceLevel: z
      .enum(["BEGINNER", "INTERMEDIATE", "ADVANCED", "PROFESSIONAL"])
      .describe("Trading experience level"),
    tradingStyle: z
      .enum(["INTRADAY", "SWING", "POSITIONAL", "LONG_TERM"])
      .describe("Primary trading style"),
    riskTolerance: z
      .enum(["CONSERVATIVE", "MODERATE", "AGGRESSIVE"])
      .describe("Risk tolerance profile"),
    capitalAllocatedInr: z
      .number()
      .min(1000)
      .describe("Approximate capital allocated in INR"),
    maxDailyLossInr: z
      .number()
      .min(100)
      .describe("Maximum acceptable daily loss in INR"),
    maxRiskPerTradePct: z
      .number()
      .min(0.1)
      .max(5)
      .default(1.0)
      .describe("Maximum risk per trade (%)"),
    maxSimultaneousPositions: z
      .number()
      .int()
      .min(1)
      .max(25)
      .default(5)
      .describe("Maximum simultaneous open positions"),
    preferredSegments: z
      .array(z.string())
      .min(1)
      .describe("Preferred market segments (e.g. NSE_EQ, NIFTY50)"),
    notificationPrefs: z
      .object({
        inApp: z.boolean(),
        email: z.boolean(),
        telegram: z.boolean(),
        push: z.boolean(),
      })
      .describe("Notification channel preferences"),
    acceptTerms: z
      .boolean()
      .refine((v) => v === true, "Terms and conditions must be accepted")
      .describe("Explicit acceptance of Terms and Conditions"),
    acceptRiskDisclosure: z
      .boolean()
      .refine((v) => v === true, "Risk disclosure must be accepted")
      .describe("Explicit acceptance of Indian equity & algo risk disclosure"),
  }),
  run: async (input) => {
    const ownerEmail = getRequestUserEmail();
    if (!ownerEmail) fail("Not authenticated", { statusCode: 401 });
    if (input.maxDailyLossInr > input.capitalAllocatedInr) {
      fail("Max daily loss cannot exceed allocated capital", {
        errorCode: "INVALID_RISK_LIMIT",
        statusCode: 400,
      });
    }

    const orgId = getRequestOrgId();
    const now = new Date().toISOString();
    const db = getDb();

    return db.transaction(async (tx) => {
      const [existingProfile] = await tx
        .select()
        .from(schema.userProfiles)
        .where(eq(schema.userProfiles.ownerEmail, ownerEmail))
        .limit(1);

      let savedProfile;
      if (existingProfile) {
        const [updated] = await tx
          .update(schema.userProfiles)
          .set({
            fullName: input.fullName.trim(),
            phone: input.phone.trim(),
            country: input.country,
            timezone: input.timezone,
            experienceLevel: input.experienceLevel,
            tradingStyle: input.tradingStyle,
            riskTolerance: input.riskTolerance,
            capitalAllocatedInr: input.capitalAllocatedInr,
            maxDailyLossInr: input.maxDailyLossInr,
            preferredSegmentsJson: JSON.stringify(input.preferredSegments),
            notificationPrefsJson: JSON.stringify(input.notificationPrefs),
            onboardingCompleted: true,
            updatedAt: now,
          })
          .where(eq(schema.userProfiles.id, existingProfile.id))
          .returning();
        savedProfile = updated;
      } else {
        const [inserted] = await tx
          .insert(schema.userProfiles)
          .values({
            id: crypto.randomUUID(),
            ownerEmail,
            orgId,
            fullName: input.fullName.trim(),
            phone: input.phone.trim(),
            country: input.country,
            timezone: input.timezone,
            experienceLevel: input.experienceLevel,
            tradingStyle: input.tradingStyle,
            riskTolerance: input.riskTolerance,
            capitalAllocatedInr: input.capitalAllocatedInr,
            maxDailyLossInr: input.maxDailyLossInr,
            preferredSegmentsJson: JSON.stringify(input.preferredSegments),
            notificationPrefsJson: JSON.stringify(input.notificationPrefs),
            executionMode: "USER_CONFIRMED",
            onboardingCompleted: true,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        savedProfile = inserted;
      }

      const [existingRisk] = await tx
        .select()
        .from(schema.riskProfiles)
        .where(eq(schema.riskProfiles.ownerEmail, ownerEmail))
        .limit(1);

      let savedRisk;
      if (existingRisk) {
        const [updatedRisk] = await tx
          .update(schema.riskProfiles)
          .set({
            maxRiskPerTradePct: input.maxRiskPerTradePct,
            maxDailyLossInr: input.maxDailyLossInr,
            maxSimultaneousPositions: input.maxSimultaneousPositions,
            maxOrderValueInr: Math.min(input.capitalAllocatedInr * 0.25, 250000),
            updatedAt: now,
          })
          .where(eq(schema.riskProfiles.id, existingRisk.id))
          .returning();
        savedRisk = updatedRisk;
      } else {
        const [insertedRisk] = await tx
          .insert(schema.riskProfiles)
          .values({
            id: crypto.randomUUID(),
            ownerEmail,
            orgId,
            maxRiskPerTradePct: input.maxRiskPerTradePct,
            maxDailyLossInr: input.maxDailyLossInr,
            maxSimultaneousPositions: input.maxSimultaneousPositions,
            maxOrderValueInr: Math.min(input.capitalAllocatedInr * 0.25, 250000),
            updatedAt: now,
          })
          .returning();
        savedRisk = insertedRisk;
      }

      await tx.insert(schema.userConsents).values([
        {
          id: crypto.randomUUID(),
          ownerEmail,
          orgId,
          consentType: "TERMS",
          version: "1.0",
          accepted: true,
          acceptedAt: now,
          contextNote: "Onboarding acceptance",
        },
        {
          id: crypto.randomUUID(),
          ownerEmail,
          orgId,
          consentType: "RISK_DISCLOSURE",
          version: "1.0",
          accepted: true,
          acceptedAt: now,
          contextNote: "Indian equity & algo risk disclosure",
        },
      ]);

      if (!savedProfile) {
        fail("Failed to persist onboarding profile", { statusCode: 500 });
      }

      await tx.insert(schema.auditLogs).values({
        id: crypto.randomUUID(),
        ownerEmail,
        orgId,
        action: existingProfile ? "ONBOARDING_UPDATED" : "ONBOARDING_COMPLETED",
        entityType: "user_profile",
        entityId: savedProfile.id,
        metadataJson: JSON.stringify({
          tradingStyle: input.tradingStyle,
          riskTolerance: input.riskTolerance,
          executionMode: savedProfile.executionMode,
        }),
        createdAt: now,
      });

      return { profile: savedProfile, riskProfile: savedRisk };
    });
  },
});
