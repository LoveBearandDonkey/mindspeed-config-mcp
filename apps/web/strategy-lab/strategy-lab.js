import validate from './validate-case.generated.js';
import { createStrategyDemoCase, GiB } from '../../../packages/config-core/src/strategy-demo-case.js';

const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gib = value => (value/GiB).toFixed(2);
const labels={rejected:'预算或策略不满足','needs-evidence':'假设下可容纳 · 待证据','within-covered-scope':'已覆盖范围内预计可容纳','observed-over-budget':'实测超预算','precision-failed':'精度复验未通过'};
const key='mindspeed-strategy-case/v1';
let current=createStrategyDemoCase(), result=null, selected='A', selectionTime=null, currentRank=null;
let assessor=null, executionMode='本地纯计算预览', generation=0;
const views=new Set();
const styles=`
:host{display:block;color:#172033;font:14px/1.65 system-ui,'Microsoft YaHei',sans-serif;--blue:#4564cf;--line:#e1e6ee}*{box-sizing:border-box}button,input,select{font:inherit}button{cursor:pointer;background:white;color:inherit;border:1px solid var(--line);border-radius:7px;padding:7px 13px}button:hover{border-color:var(--blue);color:var(--blue)}button:disabled{opacity:.4;cursor:default}button.active,.primary{background:#263e86;color:white;border-color:#263e86}input,select{border:1px solid var(--line);border-radius:6px;padding:7px;background:white;max-width:100%}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #adc3ff;outline-offset:2px}.lab{max-width:1360px;margin:auto;padding:24px;background:#f7f9fc;border:1px solid var(--line);border-radius:12px}.eyebrow{color:#6273a4;font-size:11px;letter-spacing:1px}.heading{display:flex;justify-content:space-between;gap:20px;align-items:start}h2{font-size:26px;line-height:1.4;margin:5px 0 10px;font-weight:650}h3{font-size:16px;margin:0 0 12px}.muted{color:#68758a;font-size:12px}p{margin:8px 0}.actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.badge{display:inline-block;background:#e9eefb;color:#3c5596;padding:3px 8px;border-radius:4px;font-size:11px}.warn{color:#9b5b16}.good{color:#148574}.error{padding:14px;background:#fff0ee;color:#9c352b;white-space:pre-wrap}.steps{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:20px 0}.steps button{text-align:left;padding:12px}.steps small{display:block;font-size:11px;opacity:.7}.grid{display:grid;grid-template-columns:310px minmax(0,1fr);gap:18px}.panel{background:white;border:1px solid var(--line);border-radius:8px;padding:18px;min-width:0}.stack{display:grid;gap:14px}.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:12px 0}.metric{padding:12px;background:#f4f6fa;border-radius:6px;font-size:12px}.metric b{display:block;font-size:22px;font-weight:600}.field{display:block;margin-bottom:12px;font-size:12px;color:#627086}.field input,.field select{display:block;width:100%;margin-top:4px}.scope-map{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}.scope-cell{font-size:11px;padding:8px 4px;background:#f5f7fa;text-align:center}.scope-cell.on{background:#e7ecff;color:#3452a2;border-color:#9eaee0}.scope-cell.swap{background:#e0f4ef;color:#177564}.scope-cell b{display:block}.table{overflow:auto}table{width:100%;border-collapse:collapse;font-size:12px}td,th{text-align:left;padding:10px;border-bottom:1px solid var(--line);vertical-align:top}th{color:#748096;font-weight:500;white-space:nowrap}tr.selected{background:#edf2ff}td button{font-size:12px;padding:4px 8px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.6;background:#f4f6fa;border:1px solid var(--line);border-radius:6px;padding:14px;max-height:360px;overflow:auto}details{margin:10px 0}summary{cursor:pointer;color:#536486}.notice{padding:12px 14px;background:#fff7e8;border-left:3px solid #d2a463;font-size:12px}.chart{width:100%;display:block;min-height:220px;background:#fbfcff;border:1px solid var(--line);border-radius:7px}.chart text{font:11px system-ui;fill:#778398}.chart line{stroke:#e4e8ef}.chart path{fill:none;stroke-width:2.5}.legend{display:flex;gap:14px;flex-wrap:wrap;font-size:12px;margin:8px 0}.legend span{border-left:12px solid var(--color);padding-left:5px}.footer{border-top:1px solid var(--line);margin-top:18px;padding-top:12px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}.scope-count{font-size:22px;color:#3452a2}.source{font-size:11px;color:#7a869a;overflow-wrap:anywhere}.hidden{display:none}.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.rank{margin:12px 0}.rank select{max-width:180px}.pending{opacity:.55;pointer-events:none}.allocation{cursor:pointer}.tick{color:#3452a2} @media(max-width:900px){.grid{grid-template-columns:1fr}.steps{grid-template-columns:1fr 1fr}.lab{padding:14px}.metrics{grid-template-columns:1fr 1fr}.scope-map{grid-template-columns:repeat(4,1fr)}.heading{flex-direction:column}.pair{grid-template-columns:1fr}}`;

function emitCase() {
  try{localStorage.setItem(key,JSON.stringify(current));}catch{}
  window.dispatchEvent(new CustomEvent('strategy-case-change',{detail:{case:current,result}}));
}
async function assess(persist=true) {
  if(!assessor)return;
  const ticket=++generation;
  for(const view of views)view.busy=true,view.draw();
  try {
    if(!validate(current))throw new Error('案例格式不符合契约：'+JSON.stringify(validate.errors.slice(0,4)));
    const response=await assessor(structuredClone(current));
    if(ticket!==generation)return;
    if(response?.tool!=='assess_training_strategy'||!response.data?.candidates)throw new Error('没有收到策略工具的结构化结果');
    result=response;
    if(!result.data.candidates.some(row=>row.id===selected))selected=result.data.candidates[0].id;
    if(persist)emitCase();
    for(const view of views)view.error=null;
  }catch(error){for(const view of views)view.error=error.message;}
  finally{if(ticket===generation)for(const view of views)view.busy=false,view.draw();}
}
function chosen(){return result?.data.candidates.find(row=>row.id===selected);}
function rankOf(candidate){return candidate?.memory.ranks.find(row=>row.rank===(currentRank??candidate.memory.worst_rank))??candidate?.memory.ranks[0];}
function download(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function chart(candidate){
  const rank=rankOf(candidate);if(!rank)return '';
  const rows=result.data.candidates, colors=['#a8afbd','#4269cf','#149f89','#af8652','#8d62bb'];
  const maxTime=Math.max(1,...rows.flatMap(row=>row.memory.ranks.flatMap(r=>r.samples.map(s=>s.time_ms))));
  const maxMemory=Math.max(rank.capacity_bytes*1.1,...rows.flatMap(row=>row.memory.ranks.map(r=>r.peak_bytes*1.05)));
  const x=t=>48+t/maxTime*730,y=b=>210-b/maxMemory*180;
  let svg=`<svg viewBox="0 0 800 250" class="chart" role="img" aria-label="同一 Rank 的各候选设备驻留曲线，虚线为预算">`;
  for(const fraction of [0,.25,.5,.75,1])svg+=`<line x1="48" x2="778" y1="${y(maxMemory*fraction)}" y2="${y(maxMemory*fraction)}"/><text x="4" y="${y(maxMemory*fraction)+4}">${gib(maxMemory*fraction)}</text><text x="${x(maxTime*fraction)}" y="238">${(maxTime*fraction).toFixed(0)} ms</text>`;
  svg+=`<line style="stroke:#ce8e61;stroke-dasharray:5 4" x1="48" x2="778" y1="${y(rank.budget_bytes)}" y2="${y(rank.budget_bytes)}"/>`;
  rows.forEach((row,index)=>{const own=row.memory.ranks.find(r=>r.rank===rank.rank);if(!own)return;let d='';own.samples.forEach((sample,i)=>{if(i)d+=`H${x(sample.time_ms)}`;d+=`${i?'V':'M'+x(sample.time_ms)+','}${y(sample.device_bytes)}`;});svg+=`<path d="${d}" style="stroke:${colors[index%colors.length]};opacity:${row.id===selected?1:.35}"/>`;});
  const time=selectionTime??rank.peak_time_ms;
  svg+=`<line style="stroke:#283f82" x1="${x(time)}" x2="${x(time)}" y1="25" y2="215"/>`;
  svg+='</svg>';
  return svg+`<div class="legend">${rows.map((row,index)=>`<span style="--color:${colors[index%colors.length]}">${esc(row.id)} · ${esc(row.name)}</span>`).join('')}</div><label class="field">检查时刻 · ${time.toFixed(1)} ms<input data-time type="range" min="0" max="${maxTime}" step="0.1" value="${time}"></label>`;
}
function scopeView(candidate){
  const regions=candidate.resolution.regions;
  return `<div class="grid"><aside class="panel"><h3>选择细粒度范围</h3><p class="muted">内置案例可编辑；导入案例保留其真实事件，不擅自重写。</p>
    <label class="field">训练后端<select data-control="backend">${['FSDPTurbo','Megatron'].map(v=>`<option ${current.backend.name===v?'selected':''}>${v}</option>`).join('')}</select></label>
    <label class="field">作用范围<select data-control="scope"><option value="type">模块类型 · 全部适用层</option><option value="instance">指定模块实例</option></select></label>
    <label class="field">目标<select data-control="target"><option value="mlp">整个 MLP</option><option value="attention">Core Attention</option>${current.modules.map(m=>`<option value="${esc(m.id)}">${esc(m.id)} · Rank ${m.rank}</option>`).join('')}</select></label>
    <label class="field">保存策略<select data-control="policy"><option value="recompute">重计算</option><option value="swap">Swap</option><option value="keep">全部保留</option></select></label>
    <div class="pair"><label class="field">容量 / GiB<input data-control="capacity" type="number" min="1" max="512" value="${current.ranks[0].capacity_bytes/GiB}"></label><label class="field">安全余量 / GiB<input data-control="safety" type="number" min="0" max="511" value="${current.ranks[0].safety_bytes/GiB}"></label></div>
    <button data-act="apply" class="primary" ${current.data_level!=='synthetic'?'disabled':''}>生成我的候选并比较</button><p class="muted">边界更改会产生新作业指纹；旧证据不自动沿用。</p></aside>
    <section class="panel"><h3>全局策略地图 · ${esc(candidate.name)}</h3><p><span class="scope-count">${regions.length}</span> 个区域 · ${new Set(regions.map(r=>r.rank)).size} 个 Rank · ${esc(current.backend.version)}</p>
    <div class="scope-map">${current.modules.map(module=>{const r=regions.find(r=>r.module_id===module.id);return `<button class="scope-cell ${r?'on':''} ${r?.policy==='swap'?'swap':''}" data-module="${esc(module.id)}" title="${esc(module.path+' · '+module.boundary)}"><b>${esc(module.id)}</b>R${module.rank} · ${esc(r?.policy??'keep')}</button>`;}).join('')}</div>
    <div class="notice">${current.data_level==='synthetic'?'合成模块树，尚未匹配真实模型。':'作用对象来自导入的版本化模块清单。'}“配置范围”与“运行覆盖”分别核对；本页不会把路径匹配当成实际执行。</div>
    <details><summary>展开实例路径、计算边界与来源</summary><div class="table"><table><tr><th>实例</th><th>计算边界</th><th>来源</th></tr>${regions.map(r=>`<tr><td>${esc(r.path)}</td><td>${esc(r.boundary)}</td><td>${esc(r.source_ref)}</td></tr>`).join('')}</table></div></details>
    ${candidate.resolution.issues.length?`<pre>${esc(JSON.stringify(candidate.resolution.issues,null,2))}</pre>`:''}</section></div>`;
}
function memoryView(candidate){
  const rank=rankOf(candidate);if(!rank)return '';
  const time=selectionTime??rank.peak_time_ms;
  const sample=[...rank.samples].reverse().find(row=>row.time_ms<=time);
  return `<section class="panel"><div class="row"><h3>在峰值处核对同时存活的对象</h3><label class="rank">检查 Rank <select data-rank>${candidate.memory.ranks.map(r=>`<option value="${r.rank}" ${r.rank===rank.rank?'selected':''}>${r.rank} · Stage ${r.stage}${r.rank===candidate.memory.worst_rank?' · 最坏 Rank':''}</option>`).join('')}</select></label><button data-act="peak">定位峰值</button><button data-act="first" ${rank.first_violation?'':'disabled'}>首个预算超限点</button></div>
    <div class="metrics"><div class="metric">设备峰值<b>${gib(rank.peak_bytes)} GiB</b>@ ${rank.peak_time_ms.toFixed(1)} ms</div><div class="metric">扣除安全余量后<b class="${rank.margin_bytes<0?'warn':'good'}">${gib(rank.margin_bytes)} GiB</b>设备预算 ${gib(rank.budget_bytes)} GiB</div><div class="metric">该 Rank 主机峰值<b>${gib(rank.host_peak_bytes)} GiB</b>共享主机汇总另行检查</div></div>
    ${chart(candidate)}<p>${time.toFixed(1)} ms · ${sample?.objects.length??0} 块独立存储 · ${esc(labels[candidate.status])}</p>
    <div class="table"><table><thead><tr><th>对象 / 模块</th><th>空间与归属</th><th>驻留区间</th><th>大小</th></tr></thead><tbody>${(sample?.objects??[]).map(obj=>`<tr><td>${esc(obj.object_id)}<small class="source"> · ${esc(obj.kind)}</small></td><td>${esc(obj.space)} · mb ${obj.microbatch}</td><td>${obj.start_ms.toFixed(1)}–${obj.end_ms.toFixed(1)} ms</td><td>${gib(obj.bytes)} GiB</td></tr>`).join('')}</tbody></table></div>
    <details><summary>主机汇总、超预算区间与覆盖缺口</summary><pre>${esc(JSON.stringify({hosts:candidate.memory.hosts,intervals:rank.intervals,gaps:candidate.gaps},null,2))}</pre></details></section>`;
}
function compareView(candidate){
  return `<section class="panel"><h3>容量先筛选，再决定下一笔验证预算</h3><div class="table"><table><thead><tr><th>候选</th><th>最坏 Rank 峰值</th><th>主机峰值</th><th>预测步时</th><th>证据步时</th><th>结果</th></tr></thead><tbody>${result.data.candidates.map(row=>{const worst=row.memory.ranks.find(r=>r.rank===row.memory.worst_rank);return `<tr class="${row.id===selected?'selected':''}"><td><button data-select="${esc(row.id)}">${esc(row.id)} · ${esc(row.name)}</button></td><td>R${worst?.rank} · ${gib(worst?.peak_bytes??0)} GiB</td><td>${gib(Math.max(0,...row.memory.hosts.map(h=>h.peak_bytes)))} GiB</td><td>${row.predicted_step_ms?.toFixed(1)??'缺依据'} ms</td><td>${row.observed_step_ms?.toFixed(1)??'未关联'}${row.observed_step_ms?' ms':''}</td><td>${esc(labels[row.status])}${row.reasons.length?'<p class="warn">'+row.reasons.map(esc).join('；')+'</p>':''}</td></tr>`;}).join('')}</tbody></table></div>
    <p><b>当前优先验证：${esc(result.data.priority_candidate??'暂无')}</b> · ${esc(result.data.ranking_scope)}</p>
    <div class="actions"><button data-act="example-evidence">加入 swap 开销偏差的合成回放</button><button data-act="import-evidence">导入运行证据 JSON</button><button data-act="evidence-template">导出证据模板</button></div>
    <div class="notice">${current.data_level==='synthetic'?'合成回放不升级为实测，也不构成生产推荐。':'只有匹配作业指纹、候选版本、后端和设备的运行证据参与比较。'}没有统一 FLOPs 和硬件峰值口径时不展示 MFU。</div>
    <div class="pair"><div><h3>下一步最值得核对什么</h3><p>${esc(candidate.verification.next_probe)}</p></div><div><h3>仍缺哪些信息</h3><p>${candidate.gaps.map(esc).join('；')||'已覆盖范围外仍需独立验证'}</p></div></div>
    <details><summary>证据及预测偏差</summary><pre>${esc(JSON.stringify({linked:candidate.evidence,ignored:current.evidence.length-result.data.candidates.reduce((n,r)=>n+r.evidence.length,0),peak_error_bytes:candidate.peak_error_bytes},null,2))}</pre></details></section>`;
}
function diffView(candidate){
  return `<section class="panel"><h3>${esc(candidate.id)} · 证据、策略差异与复验要求</h3><div class="pair"><div><p>原策略</p><pre>${esc(JSON.stringify(candidate.changes.map(c=>({path:c.path,value:c.before})),null,2))}</pre></div><div><p>候选策略</p><pre>${esc(JSON.stringify(candidate.changes.map(c=>({path:c.path,value:c.after})),null,2))}</pre></div></div>
    <div class="notice">这是可审阅的策略差异；尚未生成或写入目标后端的可执行补丁。真实模型路径和框架版本确认后，才能编译为配置或代码修改。</div>
    <div class="metrics"><div class="metric">容量判断<b style="font-size:16px">${esc(labels[candidate.status])}</b>${esc(candidate.confidence)}</div><div class="metric">精度复验<b style="font-size:16px">${esc(candidate.verification.precision)}</b>局部与整网分开验</div><div class="metric">执行状态<b style="font-size:16px">未提交训练</b>不自动修改源文件</div></div>
    <p>${esc(candidate.verification.scope)}</p><p><b>下一轮验证：</b>${esc(candidate.verification.next_probe)}</p>
    <div class="actions"><button data-act="export-review" class="primary">导出候选差异与验证计划</button><button data-act="export-result">导出完整分析</button></div>
    <details><summary>候选绑定与计算依据</summary><pre>${esc(JSON.stringify({case_fingerprint:result.data.case_fingerprint,backend:current.backend,revision:candidate.revision,task_costs:current.candidates.find(c=>c.id===selected)?.tasks,source_ref:result.data.source_ref},null,2))}</pre></details></section>`;
}

class StrategyLab extends HTMLElement {
  constructor(){super();this.attachShadow({mode:'open'});this.step=0;this.busy=false;this.error=null;}
  connectedCallback(){views.add(this);this.step=Number(this.getAttribute('step')??0);this.draw();if(!result)assess(false);}
  disconnectedCallback(){views.delete(this);}
  resetCase(){current=createStrategyDemoCase();selected='A';selectionTime=null;currentRank=null;assess();}
  draw(){
    const candidate=chosen();
    this.shadowRoot.innerHTML=`<style>${styles}</style><div class="lab"><div class="heading"><div><div class="eyebrow">TRAINING STRATEGY / CAPACITY / EVIDENCE</div><h2>细粒度策略，先放得下，再挑更快的</h2><p class="muted">${esc(current.id)} · 作业 v${current.revision} · ${esc(current.backend.name)} / ${esc(current.backend.version)} · ${esc(executionMode)}</p></div><div class="actions"><button data-act="import-case">导入作业案例</button><button data-act="export-case">导出案例</button><button data-act="reset">重置教学案例</button></div></div>
      <p>${esc(current.objective)}</p><span class="badge">${current.data_level==='synthetic'?'合成案例 · 非实测':'输入驱动模型 · 核对来源'}</span> <span class="muted">${result?'指纹 '+result.data.case_fingerprint.slice(0,12):'等待分析'} · ${current.coverage.phases.map(esc).join(' / ')}</span>
      <div class="steps">${[['策略范围','确认真实边界'],['容量与生命周期','定位峰值和驻留对象'],['候选与下一步取证','解释代价与排序'],['差异与复验','交付可审阅记录']].map(([title,note],i)=>`<button data-step="${i}" class="${this.step===i?'active':''}">0${i+1} · ${title}<small>${note}</small></button>`).join('')}</div>
      ${this.error?'<div class="error">'+esc(this.error)+'</div>':''}<div class="${this.busy?'pending':''}">${candidate?`<div class="row" style="margin-bottom:12px"><label>当前候选 <select data-candidate>${result.data.candidates.map(c=>`<option value="${esc(c.id)}" ${c.id===selected?'selected':''}>${esc(c.id+' · '+c.name)}</option>`).join('')}</select></label><span class="muted">${esc(labels[candidate.status])}</span></div>${[scopeView,memoryView,compareView,diffView][this.step](candidate)}`:'<p>正在读取并计算案例…</p>'}</div>
      <div class="footer muted">${current.data_level==='synthetic'?'内置数值用于解释与回归；真实模块匹配、后端适配和运行验证尚未完成。':''} ${esc(current.coverage.missing.join('；'))}<br>跨页面使用同一案例请导出／导入 JSON；同源页面可同步。全过程不启动训练。</div><input type="file" data-file accept="application/json,.json" hidden></div>`;
    // A new DOM tree is built each render, so handlers are attached directly to that tree.
    this.shadowRoot.querySelector('.lab').onclick=event=>this.onClick(event);
    this.shadowRoot.querySelector('.lab').onchange=event=>this.onChange(event);
  }
  repaint(){for(const view of views)view.draw();}
  onClick(event){
    const button=event.target.closest('button');if(!button||button.disabled)return;
    if(button.dataset.step!==undefined){this.step=Number(button.dataset.step);this.draw();return;}
    if(button.dataset.select){selected=button.dataset.select;selectionTime=null;this.repaint();return;}
    if(button.dataset.module){const item=current.modules.find(m=>m.id===button.dataset.module);this.shadowRoot.querySelector('[data-control="scope"]').value='instance';this.shadowRoot.querySelector('[data-control="target"]').value=item.id;return;}
    const action=button.dataset.act;
    if(action==='apply'){
      const field=name=>this.shadowRoot.querySelector(`[data-control="${name}"]`).value;
      const capacity=Number(field('capacity')),safety=Number(field('safety'));
      if(!(capacity>0&&safety>=0&&safety<capacity)){this.error='设备容量须大于安全余量，且两者均为有效数值。';this.draw();return;}
      const scope=field('scope'),target=field('target');
      if((scope==='type'&&!['mlp','attention'].includes(target))||(scope==='instance'&&!current.modules.some(m=>m.id===target))){this.error='作用范围与目标不匹配：请选择模块类型或具体实例。';this.draw();return;}
      const revision=current.revision+1;
      current=createStrategyDemoCase({backend:field('backend'),policy:field('policy'),scope,target,capacity,safety});current.revision=revision;
      selected='custom';selectionTime=null;currentRank=null;this.step=1;assess();return;
    }
    if(action==='peak'){selectionTime=rankOf(chosen()).peak_time_ms;this.repaint();}
    if(action==='first'){selectionTime=rankOf(chosen()).first_violation?.time_ms??null;this.repaint();}
    if(action==='reset')this.resetCase();
    if(action==='export-case')download(current,current.id+'.json');
    if(action==='export-result')download(result,current.id+'-analysis.json');
    if(action==='export-review')download({case_id:current.id,case_fingerprint:result.data.case_fingerprint,candidate:chosen(),real_execution:false},current.id+'-'+selected+'-review.json');
    if(action==='example-evidence'){
      if(current.data_level!=='synthetic'){this.error='真实案例请导入运行证据；合成回放仅用于教学案例。';this.draw();return;}
      current.evidence=result.data.candidates.filter(c=>['A','B'].includes(c.id)).map(c=>({candidate_id:c.id,case_fingerprint:result.data.case_fingerprint,candidate_revision:c.revision,backend_version:current.backend.version,device:current.device,rank:c.memory.worst_rank,step_ms:c.predicted_step_ms+(c.id==='B'?45:2),peak_bytes:rankOf(c).peak_bytes,precision_pass:true,source_ref:'synthetic:swap-wait-underestimated',data_level:'synthetic'}));assess();
    }
    if(action==='evidence-template')download({candidate_id:selected,case_fingerprint:result.data.case_fingerprint,candidate_revision:chosen().revision,backend_version:current.backend.version,device:current.device,rank:chosen().memory.worst_rank,step_ms:null,peak_bytes:null,precision_pass:false,source_ref:'填写真实运行记录路径或标识',data_level:'measured'},'evidence-template.json');
    if(action==='import-case'||action==='import-evidence'){this.importKind=action;this.shadowRoot.querySelector('[data-file]').click();}
  }
  async onChange(event){
    const el=event.target;
    if(el.matches('[data-candidate]')){selected=el.value;selectionTime=null;this.repaint();}
    if(el.matches('[data-rank]')){currentRank=Number(el.value);selectionTime=null;this.repaint();}
    if(el.matches('[data-time]')){selectionTime=Number(el.value);this.draw();}
    if(el.matches('[data-file]')&&el.files[0]){
      try{
        if(el.files[0].size>15_000_000)throw new Error('案例文件超过 15 MB');
        const input=JSON.parse(await el.files[0].text());
        const next=this.importKind==='import-case'?input:{...current,evidence:Array.isArray(input)?input:[input]};
        if(!validate(next))throw new Error('输入未通过契约：'+JSON.stringify(validate.errors.slice(0,4)));
        current=next;selectionTime=null;currentRank=null;await assess();
      }catch(error){this.error=error.message;this.draw();}
    }
  }
}

export function registerStrategyLab(assessCase,mode='本地纯计算预览') {
  assessor=assessCase;executionMode=mode;
  if(!result)try{const stored=JSON.parse(localStorage.getItem(key));if(validate(stored))current=stored;}catch{}
  if(!customElements.get('strategy-lab'))customElements.define('strategy-lab',StrategyLab);
  window.addEventListener('storage',event=>{if(event.key!==key||!event.newValue)return;try{const next=JSON.parse(event.newValue);if(validate(next)){current=next;assess(false);}}catch{}});
  assess(false);
}
export function installStrategyLauncher(assessCase,mode) {
  registerStrategyLab(assessCase,mode);
  const launcher=document.createElement('button');launcher.textContent='细粒度调优 →';launcher.type='button';
  launcher.style.cssText='position:fixed;bottom:18px;left:18px;z-index:9000;background:#263e86;color:white;border:0;border-radius:9px;padding:12px 18px;font:14px system-ui;box-shadow:0 4px 20px #1b315533;cursor:pointer';
  const dialog=document.createElement('dialog');dialog.style.cssText='width:96vw;max-width:1500px;height:94vh;border:1px solid #dbe1ec;border-radius:12px;padding:16px;overflow:auto;background:#f7f9fc';
  const close=document.createElement('button');close.textContent='返回配置工作台';close.style.cssText='padding:8px 14px;margin-bottom:12px;cursor:pointer';close.onclick=()=>dialog.close();
  const lab=document.createElement('strategy-lab');dialog.append(close,lab);document.body.append(launcher,dialog);launcher.onclick=()=>dialog.showModal();
}
