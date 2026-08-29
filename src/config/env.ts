export interface AppConfig {
  referenceStoreUrl: string;
  runnerTimeoutMs: number;
  logLevel: "debug" | "info" | "warn" | "error";
}

const LOG_LEVELS = new Set<AppConfig["logLevel"]>(["debug", "info", "warn", "error"]);

export function loadConfig(env: Partial<Record<string, string | undefined>> = process.env): AppConfig {
  const referenceStoreUrl = env.AGENT_QA_REFERENCE_STORE_URL ?? "https://example.myshopify.com";
  const timeoutValue = Number(env.AGENT_QA_RUNNER_TIMEOUT_MS ?? 60_000);
  const rawLogLevel = env.AGENT_QA_LOG_LEVEL ?? "info";

  if (!Number.isFinite(timeoutValue) || timeoutValue <= 0) {
    throw new Error("AGENT_QA_RUNNER_TIMEOUT_MS must be a positive number.");
  }

  if (!LOG_LEVELS.has(rawLogLevel as AppConfig["logLevel"])) {
    throw new Error("AGENT_QA_LOG_LEVEL must be one of debug, info, warn, or error.");
  }

  return {
    referenceStoreUrl,
    runnerTimeoutMs: timeoutValue,
    logLevel: rawLogLevel as AppConfig["logLevel"]
  };
}
