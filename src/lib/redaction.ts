const REDACTED = "[REDACTED]";

/**
 * Sensitive key matcher. Intentionally avoids bare "session" so domain fields
 * like sessionState / sessionPresent are preserved while sessionToken is redacted.
 */
const SENSITIVE_KEY_PATTERN =
  /(authorization|set-cookie|^cookie$|cookieheader|cookies|^token$|access[_-]?token|refresh[_-]?token|id[_-]?token|session[_-]?token|session[_-]?id|secret|password|passwd|payment|card[_-]?number|cardnumber|cvv|cvc|^pan$|ssn|api[_-]?key|access[_-]?key|client[_-]?secret|credit[_-]?card|debit[_-]?card|bearer)/i;

const TOKENISH_VALUE_PATTERN =
  /(Bearer\s+[A-Za-z0-9._\-+=\/]+|sk-[A-Za-z0-9._-]+|shpat_[A-Za-z0-9._-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/g;

const PAYMENT_LIKE_VALUE_PATTERN =
  /\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|6(?:011|5[0-9]{2})[0-9]{12})\b/g;

const COOKIE_PAIR_PATTERN =
  /(?:^|;\s*)(?:session(?:id|_id|_token)?|sid|auth(?:token)?|jwt|csrf)[=:][^;]+/i;

export function redactText(value: string): string {
  let next = value.replace(TOKENISH_VALUE_PATTERN, REDACTED);
  next = next.replace(PAYMENT_LIKE_VALUE_PATTERN, REDACTED);

  if (COOKIE_PAIR_PATTERN.test(next)) {
    return REDACTED;
  }

  return next;
}

function sanitizeValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "string") {
    return redactText(value);
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeValue(entry));
  }

  if (typeof value === "object") {
    return sanitizeEvidencePayload(value as Record<string, unknown>);
  }

  return value;
}

/**
 * Deterministic recursive sanitization for retained evidence payloads.
 * Same input always yields the same output shape and redacted values.
 */
export function sanitizeEvidencePayload(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).map(([key, value]) => {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        return [key, REDACTED];
      }

      return [key, sanitizeValue(value)];
    })
  );
}

export function sanitizeOptionalText(value: string | undefined): string | undefined {
  return value === undefined ? undefined : redactText(value);
}

export function assertNoSensitivePersistedValues(value: unknown, path = "root"): void {
  if (typeof value === "string") {
    if (
      /Bearer\s+[A-Za-z0-9._\-+=\/]+/.test(value) ||
      /sk-[A-Za-z0-9._-]+/.test(value) ||
      /shpat_[A-Za-z0-9._-]+/.test(value) ||
      PAYMENT_LIKE_VALUE_PATTERN.test(value)
    ) {
      PAYMENT_LIKE_VALUE_PATTERN.lastIndex = 0;
      throw new Error(`Sensitive value persisted at ${path}`);
    }
    PAYMENT_LIKE_VALUE_PATTERN.lastIndex = 0;
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertNoSensitivePersistedValues(entry, `${path}[${index}]`));
    return;
  }

  if (value && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key) && nested !== REDACTED) {
        throw new Error(`Sensitive key persisted without redaction at ${path}.${key}`);
      }
      assertNoSensitivePersistedValues(nested, `${path}.${key}`);
    }
  }
}
