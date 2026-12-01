// Explicit synthetic workload, not a model-specific capacity estimator or backend adapter.
export const GiB = 1024 ** 3;
export function createStrategyDemoCase({backend='FSDPTurbo',policy='recompute',target='L12.attention',scope='instance',capacity=60,safety=4}={}) {
  const modules = Array.from({length:24},(_,layer)=>['attention','mlp'].map(type=>({
    id:`L${layer}.${type}`,path:`model.layers.${layer}.${type}`,type,layer,rank:layer<12?0:1,
    boundary:type==='attention'?'Core Attention；不包含 QKV 与输出投影':'整个 MLP；内部激活不重复计数',
    policies:['keep','recompute','swap'],source_ref:'docs/strategy-capacity-model.md#synthetic-workload'}))).flat();
  const plans = [
    {id:'base',name:'原方案 · 全保留',rules:[]},
    {id:'A',name:'均衡重计算',rules:[{scope:'type',target:'mlp',policy:'recompute'}]},
    {id:'B',name:'MLP 输入交换 · 教学保存点',rules:[{scope:'type',target:'mlp',policy:'swap'}]},
    {id:'C',name:'全部区域重计算',rules:[{scope:'type',target:'attention',policy:'recompute'},{scope:'type',target:'mlp',policy:'recompute'}]},
    {id:'custom',name:'我的局部策略',rules:policy==='keep'?[]:[{scope,target,policy}]},
  ];
  const candidates = plans.map(plan=>{
    const selected = new Map();
    for (const rule of plan.rules) for (const module of modules.filter(item=>rule.scope==='type'?item.type===rule.target:item.id===rule.target)) selected.set(module.id,rule.policy);
    const recomputed=[...selected.values()].filter(value=>value==='recompute').length;
    const swapped=[...selected.values()].filter(value=>value==='swap').length;
    const overhead = recomputed*1.2+swapped*.5;
    const step=100+overhead, scale=step/100;
    const events=[];
    const add=(module,mb,suffix,start,end,bytes,space='device',kind='activation')=>events.push({
      id:`${module.id}:${mb}:${suffix}`,object_id:`${module.id}:${mb}`,storage_id:`${module.id}:${mb}:${space}`,
      module_id:module.id,rank:module.rank,microbatch:mb,stage:module.rank,space,kind,
      start_ms:start*scale,end_ms:end*scale,bytes,source_ref:'docs/strategy-capacity-model.md#synthetic-workload'});
    for(const rank of [0,1]) events.push({id:`base:${rank}`,object_id:`base:${rank}`,storage_id:`base:${rank}`,
      module_id:'runtime',rank,microbatch:0,stage:rank,space:'device',kind:'parameters-optimizer-runtime',
      start_ms:0,end_ms:step,bytes:26*GiB,source_ref:'synthetic:26GiB-combined-baseline'});
    for(const module of modules) for(const mb of [0,1]) {
      const local=module.layer%12,start=local*2+mb,bwd=92-local*2-mb,size=(module.type==='mlp'?1:.5)*GiB;
      const policy=selected.get(module.id)??'keep';
      if(policy==='keep') add(module,mb,'retained',start,bwd+1,size);
      if(policy==='recompute') {
        add(module,mb,'boundary',start,bwd+1,size*.15);
        add(module,mb,'forward-temp',start,start+1,size);
        add(module,mb,'replay',bwd-1,bwd+1,size);
      }
      if(policy==='swap') {
        add(module,mb,'copy-source',start,start+3,size);
        add(module,mb,'host',start+1,bwd,size,'host');
        add(module,mb,'prefetch',bwd-4,bwd+1,size);
      }
    }
    return {...plan,revision:1,events,tasks:[
      {id:'forward',duration_ms:40,depends_on:[],source_ref:'synthetic:forward'},
      {id:'backward',duration_ms:55,depends_on:['forward'],source_ref:'synthetic:backward'},
      {id:'unhidden-cost',duration_ms:overhead,depends_on:['backward'],source_ref:'synthetic:serialized-unhidden-cost'},
      {id:'update',duration_ms:5,depends_on:['unhidden-cost'],source_ref:'synthetic:update'}],
      changes:[{path:'memory_strategy.rules',before:[],after:plan.rules}],
    };
  });
  return {schema_version:'1.0',id:'dense-24L-2rank-fixed-shape',revision:1,data_level:'synthetic',
    backend:{name:backend,version:'synthetic-profile-v1',source_ref:'docs/strategy-capacity-model.md'},
    device:'synthetic-NPU',objective:'固定模型 / GBS 128 / seq 16K / BF16；教学规模不对应真实模型',
    coverage:{complete:false,phases:['forward','backward','update'],missing:['初始化、加载、首次优化器状态建立与保存','真实算子保存点、分配器碎片、通信 workspace']},
    ranks:[0,1].map(id=>({id,stage:id,host_id:`host-${id}`,capacity_bytes:capacity*GiB,safety_bytes:safety*GiB,host_capacity_bytes:32*GiB})),
    modules,candidates,evidence:[]};
}
