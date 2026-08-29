import type { AppConfig } from "@/config/env";

type LogLevel = AppConfig["logLevel"];

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
}

export function createLogger(level: LogLevel): Logger {
  function log(messageLevel: LogLevel, message: string, context?: Record<string, unknown>) {
    if (LEVEL_WEIGHT[messageLevel] < LEVEL_WEIGHT[level]) {
      return;
    }

    const entry = {
      level: messageLevel,
      message,
      context,
      timestamp: new Date().toISOString()
    };

    const output = JSON.stringify(entry);
    if (messageLevel === "error") {
      console.error(output);
      return;
    }
    console.log(output);
  }

  return {
    debug: (message, context) => log("debug", message, context),
    info: (message, context) => log("info", message, context),
    warn: (message, context) => log("warn", message, context),
    error: (message, context) => log("error", message, context)
  };
}

