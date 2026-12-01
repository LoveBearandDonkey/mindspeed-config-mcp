// Semantic inventory is supplied by a version-bound backend adapter, never guessed from a label.
export function resolveMemoryStrategy(trainingCase, candidate) {
  const issues = [], resolved = [];
  const inventory = new Map(trainingCase.modules.map(item => [item.id, item]));
  for (const rule of candidate.rules) {
    const matches = trainingCase.modules.filter(item => rule.scope === 'type'
      ? item.type === rule.target : item.id === rule.target);
    if (!matches.length) issues.push({ code: 'STRATEGY_TARGET_UNMATCHED', target: rule.target });
    for (const module of matches) {
      if (!module.policies.includes(rule.policy)) {
        issues.push({ code: 'STRATEGY_POLICY_UNSUPPORTED', target: module.id, policy: rule.policy });
        continue;
      }
      if (resolved.some(item => item.module_id === module.id)) {
        issues.push({ code: 'STRATEGY_DUPLICATE_TARGET', target: module.id });
        continue;
      }
      resolved.push({ module_id: module.id, path: module.path, rank: module.rank,
        layer: module.layer, boundary: module.boundary, policy: rule.policy,
        source_ref: module.source_ref });
    }
  }
  for (const item of resolved) {
    let parent = inventory.get(item.module_id)?.parent_id;
    const seen = new Set([item.module_id]);
    while (parent) {
      if (seen.has(parent)) { issues.push({ code: 'STRATEGY_PARENT_CYCLE', target: item.module_id }); break; }
      seen.add(parent);
      if (resolved.some(other => other.module_id === parent)) {
        issues.push({ code: 'STRATEGY_NESTED_REGION', target: item.module_id, parent }); break;
      }
      parent = inventory.get(parent)?.parent_id;
    }
  }
  return { valid: issues.length === 0, regions: resolved, issues,
    binding: { ...trainingCase.backend }, source_ref: 'docs/strategy-capacity-model.md#strategy' };
}
