import { resolveMemoryStrategy } from './resolve-memory-strategy.js';
import { simulateTrainingMemory } from './simulate-training-memory.js';
import { sha256Utf8 } from './sha256.js';
import { toolResult, diagnostic } from './result.js';

export function strategyCaseFingerprint(input) {
  const { evidence, ...definition } = input;
  return sha256Utf8(JSON.stringify(definition));
}

// Costs are supplied by an adapter or measurement. This does not infer latency from bytes.
export function executionCriticalPath(tasks) {
  const byId = new Map(tasks.map(task => [task.id,task])), finish = new Map(), visiting = new Set();
  if (byId.size !== tasks.length) throw new TypeError('重复任务 ID');
  function end(id) {
    if (finish.has(id)) return finish.get(id);
    const task = byId.get(id);
    if (!task || visiting.has(id)) throw new TypeError('任务依赖缺失或成环');
    if (!Number.isFinite(task.duration_ms) || task.duration_ms < 0) throw new TypeError('无效任务耗时');
    visiting.add(id);
    const value = Math.max(0,...task.depends_on.map(end))+task.duration_ms;
    visiting.delete(id); finish.set(id,value); return value;
  }
  return Math.max(0,...tasks.map(task=>end(task.id)));
}

export function assessTrainingStrategy(input) {
  const fingerprint = strategyCaseFingerprint(input);
  const synthetic = input.data_level === 'synthetic';
  const candidates = input.candidates.map(candidate => {
    const resolution = resolveMemoryStrategy(input,candidate);
    const memory = simulateTrainingMemory(input,candidate);
    let predictedStep = null, costError = null;
    try { if (candidate.tasks.length) predictedStep = executionCriticalPath(candidate.tasks); }
    catch (error) { costError = error.message; }
    const evidence = (input.evidence ?? []).filter(row => row.candidate_id === candidate.id
      && row.case_fingerprint === fingerprint && row.candidate_revision === candidate.revision
      && row.backend_version === input.backend.version && row.device === input.device);
    const real = evidence.filter(row=>row.data_level === 'measured');
    const measuredStep = real.length ? Math.max(...real.map(row=>row.step_ms)) : null;
    const example = evidence.find(row=>row.data_level === 'synthetic');
    const observedStep = measuredStep ?? example?.step_ms ?? null;
    const worst = memory.ranks.find(rank=>rank.rank===memory.worst_rank);
    const observedPeak = evidence.length ? Math.max(...evidence.map(row=>row.peak_bytes)) : null;
    const peakErrors = evidence.map(row => row.peak_bytes-(memory.ranks.find(rank=>rank.rank===row.rank)?.peak_bytes??0));
    const gaps = [...input.coverage.missing];
    if (!input.coverage.complete) gaps.push('占用或阶段覆盖尚未确认完整');
    if (synthetic) gaps.push('合成案例，未绑定真实模型与运行');
    if (!candidate.tasks.length) gaps.push('缺少计算与搬运的耗时依据');
    const reasons = [...resolution.issues.map(issue=>issue.code),...memory.issues.map(issue=>issue.code)];
    if (!memory.feasible) reasons.push('设备预算或主机容量不足');
    if (costError) reasons.push(costError);
    const eligible = resolution.valid && memory.feasible && !costError;
    const runnable = eligible && !gaps.length;
    const observedOver = real.some(row => {
      const rank = input.ranks.find(item=>item.id===row.rank);
      return !rank || row.peak_bytes > rank.capacity_bytes-rank.safety_bytes;
    });
    const precisionFailed = real.some(row=>!row.precision_pass);
    if (precisionFailed) reasons.push('所附精度复验未通过');
    const status = !eligible ? 'rejected' : observedOver ? 'observed-over-budget'
      : precisionFailed ? 'precision-failed'
      : gaps.length ? 'needs-evidence' : 'within-covered-scope';
    return { id:candidate.id, name:candidate.name, revision:candidate.revision, resolution, memory,
      predicted_step_ms:predictedStep, observed_step_ms:observedStep,
      observed_peak_bytes:observedPeak, peak_error_bytes:peakErrors.length?Math.max(...peakErrors):null,
      ranking_step_ms:observedStep??predictedStep, status, eligible:eligible&&!observedOver&&!precisionFailed, runnable:runnable&&!observedOver&&!precisionFailed,
      evidence, gaps, reasons, changes:candidate.changes,
      verification: {precision:real.length ? (real.every(row=>row.precision_pass)?'covered-samples-pass':'failed') : 'unverified',
        scope:'仅所附运行、Rank、输入与候选版本；不外推到全部训练',
        next_probe: candidate.rules.some(rule=>rule.policy==='swap')
          ? '测换出与取回完成时刻、源副本释放、主机峰值及未被计算掩盖的等待。'
          : '核对重计算的真实覆盖、边界输入与补算临时峰值；测稳定整步耗时。'},
      confidence:synthetic?'theoretical':real.length?'calibrated':'model-informed' };
  });
  const ranked = candidates.filter(row=>row.eligible && row.ranking_step_ms !== null)
    .sort((a,b)=>a.ranking_step_ms-b.ranking_step_ms);
  return toolResult({tool:'assess_training_strategy', input:{rule_profile:{framework:input.backend.name,version:input.backend.version}},
    status:'estimated', confidence:synthetic?'theoretical':'model-informed',
    warnings:[diagnostic('STRATEGY_SCOPE_LIMIT','事件模型仅检查已提供的驻留区间；未模拟分配器碎片与缺失的执行阶段。',[],
      'compatibility-gap','docs/strategy-capacity-model.md')],
    assumptions:['候选事件与任务耗时来自所标注的输入证据。','共享存储按 storage_id 去重，驻留区间左闭右开。'],
    data:{case_id:input.id,revision:input.revision,case_fingerprint:fingerprint,data_level:input.data_level,
      backend:input.backend,device:input.device,coverage:input.coverage,candidates,
      ranking:ranked.map(row=>row.id),priority_candidate:ranked[0]?.id??null,
      ranking_scope:synthetic?'合成案例中的验证顺序；不是生产推荐':'当前有耗时依据的可容纳候选；不是全局最优',
      source_ref:'docs/strategy-capacity-model.md',real_execution:false} });
}
