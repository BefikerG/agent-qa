const SENSITIVE_KEY_PATTERN = /(authorization|cookie|token|secret|password|payment|card|cvv|session)/i;
const TOKENISH_VALUE_PATTERN = /(Bearer\s+[A-Za-z0-9._-]+|sk-[A-Za-z0-9._-]+|shpat_[A-Za-z0-9._-]+)/g;

export function redactText(value: string): string {
  return value.replace(TOKENISH_VALUE_PATTERN, "[REDACTED]");
}

export function sanitizeEvidencePayload(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        return [key, "[REDACTED]"];
      }

      if (typeof value === "string") {
        return [key, redactText(value)];
      }

      if (value && typeof value === "object" && !Array.isArray(value)) {
        return [key, sanitizeEvidencePayload(value as Record<string, unknown>)];
      }

      return [key, value];
    })
  );
}

