import { defineNitroPlugin } from "@agent-native/core/server";

export default defineNitroPlugin(async () => {
  if (process.env.NODE_ENV !== "production") return;
  const { startAgentNativeOtel } = await import("@agent-native/otel");
  startAgentNativeOtel();
});
