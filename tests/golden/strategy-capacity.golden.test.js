import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {assessTrainingStrategy} from '../../packages/config-core/src/index.js';
import {createStrategyDemoCase,GiB} from '../../packages/config-core/src/strategy-demo-case.js';
export function projectStrategyCapacity(){
  const r=assessTrainingStrategy(createStrategyDemoCase());
  return {source:r.data.source_ref,confidence:r.confidence,ranking:r.data.ranking,
    candidates:r.data.candidates.map(row=>({id:row.id,status:row.status,regions:row.resolution.regions.length,
      peaks_gib:row.memory.ranks.map(rank=>Number((rank.peak_bytes/GiB).toFixed(3))),
      host_gib:row.memory.hosts.map(host=>Number((host.peak_bytes/GiB).toFixed(3))),
      predicted_step_ms:row.predicted_step_ms}))};
}
test('细粒度范围、驻留峰值、主机与候选顺序保持 Golden',()=>{
  assert.deepEqual(projectStrategyCapacity(),JSON.parse(fs.readFileSync(new URL('./strategy-capacity.golden.json',import.meta.url),'utf8')));
});
