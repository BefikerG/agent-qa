import type { Outcome } from "@/domain/enums";

const OUTCOME_PRECEDENCE: Outcome[] = [
  "invalid_setup",
  "safety_stopped",
  "runner_failed",
  "timed_out",
  "blocked",
  "passed",
  "failed"
];

export function highestPrecedenceOutcome(outcomes: Outcome[]): Outcome {
  for (const outcome of OUTCOME_PRECEDENCE) {
    if (outcomes.includes(outcome)) {
      return outcome;
    }
  }
  return "failed";
}

