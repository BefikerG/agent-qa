import {
  AUDIT_STATUSES,
  BENCHMARK_COMPARISON_OUTCOMES,
  CAPABILITY_CATEGORIES,
  COMMERCE_TASK_TYPES,
  COMPARABILITY_STATUSES,
  COMPARISON_DIMENSIONS,
  COMPARISON_MISMATCH_CATEGORIES,
  COMPARISON_VERDICTS,
  DENOMINATOR_CLASSIFICATIONS,
  DIAGNOSIS_ORIGINS,
  EQUIVALENCE_STATUSES,
  EVALUATION_DIMENSIONS,
  EVALUATION_DIMENSION_STATUSES,
  EVALUATION_VERDICTS,
  EXECUTION_MODES,
  FAILURE_CATEGORIES,
  MATERIAL_SIDE_EFFECT_KINDS,
  OUTCOMES,
  READINESS_LABELS,
  RUN_STATUSES,
  TASK_ATTEMPT_STATUSES,
  TRACE_EVENT_SEVERITIES,
  TRACE_EVENT_TYPES
} from "./enums";
import type { TaskDefinition } from "./models";

function includes<const T extends readonly string[]>(values: T, value: string): value is T[number] {
  return values.includes(value);
}

export const domainEnumSets = {
  auditStatuses: AUDIT_STATUSES,
  taskAttemptStatuses: TASK_ATTEMPT_STATUSES,
  runStatuses: RUN_STATUSES,
  outcomes: OUTCOMES,
  equivalenceStatuses: EQUIVALENCE_STATUSES,
  comparisonVerdicts: COMPARISON_VERDICTS,
  comparabilityStatuses: COMPARABILITY_STATUSES,
  comparisonDimensions: COMPARISON_DIMENSIONS,
  comparisonMismatchCategories: COMPARISON_MISMATCH_CATEGORIES,
  materialSideEffectKinds: MATERIAL_SIDE_EFFECT_KINDS,
  evaluationVerdicts: EVALUATION_VERDICTS,
  evaluationDimensions: EVALUATION_DIMENSIONS,
  evaluationDimensionStatuses: EVALUATION_DIMENSION_STATUSES,
  benchmarkComparisonOutcomes: BENCHMARK_COMPARISON_OUTCOMES,
  denominatorClassifications: DENOMINATOR_CLASSIFICATIONS,
  diagnosisOrigins: DIAGNOSIS_ORIGINS,
  readinessLabels: READINESS_LABELS,
  traceEventSeverities: TRACE_EVENT_SEVERITIES,
  traceEventTypes: TRACE_EVENT_TYPES,
  failureCategories: FAILURE_CATEGORIES,
  executionModes: EXECUTION_MODES,
  commerceTaskTypes: COMMERCE_TASK_TYPES,
  capabilityCategories: CAPABILITY_CATEGORIES
};

export function isOutcome(value: string) {
  return includes(OUTCOMES, value);
}

export function isExecutionMode(value: string) {
  return includes(EXECUTION_MODES, value);
}

export function validateTaskDefinition(task: TaskDefinition): string[] {
  const errors: string[] = [];

  if (!task.taskDefinitionId) errors.push("taskDefinitionId is required");
  if (!task.version) errors.push("version is required");
  if (!task.goal) errors.push("goal is required");
  if (!includes(COMMERCE_TASK_TYPES, task.taskType)) errors.push("taskType is invalid");
  if (task.supportedModes.length === 0) errors.push("at least one supported mode is required");
  if (task.successCriteria.filter((criterion) => criterion.required).length === 0) {
    errors.push("at least one required success criterion is required");
  }
  if (task.safetyConstraints.length === 0) errors.push("safety constraints are required");

  return errors;
}

export function roundTripJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

