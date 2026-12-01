export { computeRankTopology } from "./compute-rank-topology.js";
export { analyzePerformanceEvidence } from "./analyze-performance-evidence.js";
export { assessTrainingStrategy, strategyCaseFingerprint, executionCriticalPath } from './assess-training-strategy.js';
export { resolveMemoryStrategy } from './resolve-memory-strategy.js';
export { simulateTrainingMemory } from './simulate-training-memory.js';
export { composeAnalysisReport } from "./compose-analysis-report.js";
export { estimateTrainingCapacity } from "./estimate-training-capacity.js";
export { parseTrainingConfig } from "./parse-training-config.js";
export { planTrainingConfigCompletion } from "./plan-training-config-completion.js";
export { planTrainingConfig, preparePlanningBaseConfig } from "./plan-training-config.js";
export {
  EP_MF,
  EP_ORTHOGONAL,
  EP_SPLIT,
  dpReplica,
  epDomain,
  epGroupRows,
  epInWorld,
  expertDataParallel,
  normalizeEpMode,
  parallelWorld,
  ranksPerStage,
  readParallelConfig,
  topologyScalars,
} from "./page-rules.js";
export { validateParallelConfig } from "./validate-parallel-config.js";
export { suggestConfigFixes } from "./suggest-config-fixes.js";
export { reviewConfigChange } from "./review-config-change.js";
export { staticStrategySuggestions } from "./static-strategy-suggestions.js";
export {
  TOOL_READINESS_SOURCE,
  toolReadinessForMissingFields,
} from "./tool-readiness.js";

export const CONFIG_CORE_STATUS = Object.freeze({
  phase: "core-extraction",
  toolsImplemented: [
    "validate_parallel_config",
    "compute_rank_topology",
    "suggest_config_fixes",
    "parse_training_config",
    "estimate_training_capacity",
    "review_config_change",
  ],
});
