import assert from 'node:assert/strict';
import test from 'node:test';
import { assessTrainingStrategy, executionCriticalPath, strategyCaseFingerprint, resolveMemoryStrategy, simulateTrainingMemory } from '../src/index.js';
import {createStrategyDemoCase,GiB} from '../src/strategy-demo-case.js';
import {assertTrainingCapacityCase,assertToolResult} from '../../contracts/src/index.js';

test('版本化案例通过输入和输出契约；合成结果不声称已验证',()=>{
  const input=createStrategyDemoCase();assertTrainingCapacityCase(input);
  const result=assessTrainingStrategy(input);assertToolResult(result);
  assert.equal(result.confidence,'theoretical');
  assert.equal(result.data.priority_candidate,'B');
  assert.ok(result.data.candidates.every(row=>!row.runnable));
  assert.equal(result.data.candidates[0].memory.ranks[0].peak_bytes,62*GiB);
});
test('仅改一个 Stage 不掩盖另一个 Rank 的峰值',()=>{
  const c=createStrategyDemoCase({scope:'instance',target:'L23.mlp'});
  const row=assessTrainingStrategy(c).data.candidates.find(row=>row.id==='custom');
  assert.equal(row.memory.worst_rank,0);assert.equal(row.status,'rejected');
});
test('同一存储别名去重，释放和分配同刻采用半开区间',()=>{
  const c=createStrategyDemoCase();c.ranks=[c.ranks[0]];c.ranks[0].capacity_bytes=50;c.ranks[0].safety_bytes=0;
  const e={...c.candidates[0].events[0],bytes:30,start_ms:0,end_ms:10};
  const candidate={events:[e,{...e,id:'alias'},{...e,id:'next',storage_id:'next',start_ms:10,end_ms:20}]};
  const r=simulateTrainingMemory(c,candidate);assert.equal(r.ranks[0].peak_bytes,30);assert.equal(r.feasible,true);
});
test('共享主机按同时存活汇总，不能用每 Rank 的主机峰值掩盖超限',()=>{
  const c=createStrategyDemoCase();c.ranks.forEach(r=>{r.host_id='shared';r.host_capacity_bytes=15;});
  const e={...c.candidates[0].events[0],bytes:10,start_ms:0,end_ms:10};
  const r=simulateTrainingMemory(c,{events:[e,{...e,id:'r1',rank:1},
    {...e,id:'h0',space:'host',storage_id:'h0'},{...e,id:'h1',rank:1,space:'host',storage_id:'h1'}]});
  assert.equal(r.hosts[0].peak_bytes,20);assert.equal(r.feasible,false);
});
test('策略拒绝未知对象、不支持能力和父子重复包装',()=>{
  const c=createStrategyDemoCase();const module=c.modules[0];
  module.parent_id=c.modules[1].id;
  let r=resolveMemoryStrategy(c,{rules:[{scope:'instance',target:'unknown',policy:'swap'}]});assert.equal(r.valid,false);
  r=resolveMemoryStrategy(c,{rules:[{scope:'instance',target:module.id,policy:'recompute'},{scope:'instance',target:module.parent_id,policy:'recompute'}]});
  assert.ok(r.issues.some(i=>i.code==='STRATEGY_NESTED_REGION'));
  module.policies=['keep'];r=resolveMemoryStrategy(c,{rules:[{scope:'instance',target:module.id,policy:'swap'}]});assert.equal(r.valid,false);
});
test('依赖图计算重叠路径；缺失依赖和环不能产生步时',()=>{
  const tasks=[{id:'a',duration_ms:10,depends_on:[]},{id:'b',duration_ms:20,depends_on:[]},{id:'c',duration_ms:3,depends_on:['a','b']}];
  assert.equal(executionCriticalPath(tasks),23);
  tasks[0].depends_on=['c'];assert.throws(()=>executionCriticalPath(tasks),/成环/);
});
test('证据匹配全部身份才参与排序；合成回放不会升级为实测',()=>{
  const c=createStrategyDemoCase(),fingerprint=strategyCaseFingerprint(c);
  c.evidence=[{candidate_id:'B',candidate_revision:1,case_fingerprint:fingerprint,backend_version:c.backend.version,device:c.device,rank:0,step_ms:180,peak_bytes:44*GiB,precision_pass:true,source_ref:'synthetic-test',data_level:'synthetic'}];
  let r=assessTrainingStrategy(c);assert.equal(r.data.priority_candidate,'A');assert.equal(r.data.candidates.find(r=>r.id==='B').confidence,'theoretical');
  c.revision++;r=assessTrainingStrategy(c);assert.equal(r.data.priority_candidate,'B');assert.equal(r.data.candidates.find(r=>r.id==='B').evidence.length,0);
});
test('实测超预算会淘汰候选，校准只应用于匹配的真实案例',()=>{
  const c=createStrategyDemoCase();c.data_level='model-informed';c.coverage={complete:true,missing:[],phases:['forward','backward','update']};
  c.evidence=[{candidate_id:'B',candidate_revision:1,case_fingerprint:strategyCaseFingerprint(c),backend_version:c.backend.version,device:c.device,rank:0,step_ms:110,peak_bytes:61*GiB,precision_pass:false,source_ref:'run-test',data_level:'measured'}];
  const row=assessTrainingStrategy(c).data.candidates.find(row=>row.id==='B');assert.equal(row.status,'observed-over-budget');assert.equal(row.eligible,false);assert.equal(row.verification.precision,'failed');
});
test('无 Rank 事件和重复事件均不能得到容量可行判断',()=>{
  const c=createStrategyDemoCase(),candidate=c.candidates[0];candidate.events=[];
  assert.equal(simulateTrainingMemory(c,candidate).feasible,false);
  candidate.events=[{...c.candidates[1].events[0]}];candidate.events.push({...candidate.events[0]});
  assert.ok(simulateTrainingMemory(c,candidate).issues.some(i=>i.code==='MEMORY_DUPLICATE_EVENT'));
});
test('容量有余量但精度未通过的候选不参与推荐',()=>{
  const c=createStrategyDemoCase();c.data_level='model-informed';
  c.evidence=[{candidate_id:'B',candidate_revision:1,case_fingerprint:strategyCaseFingerprint(c),backend_version:c.backend.version,device:c.device,rank:0,step_ms:105,peak_bytes:42*GiB,precision_pass:false,source_ref:'precision-regression',data_level:'measured'}];
  const row=assessTrainingStrategy(c).data.candidates.find(row=>row.id==='B');
  assert.equal(row.status,'precision-failed');assert.equal(row.eligible,false);
});
