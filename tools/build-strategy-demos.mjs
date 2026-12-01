import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
const root=fileURLToPath(new URL('../',import.meta.url));
const targets=[
  {path:path.resolve(root,'../mindstudio-2027/planning/1113-UX六场景-MVP.html'),kind:'mvp'},
  {path:path.resolve(root,'../AI-Development-Toolchain/FSDP Turbo/重计算与Swap-激活生命周期.html'),kind:'lifecycle'},
];
const output=await build({configFile:false,logLevel:'error',build:{write:false,minify:true,
  lib:{entry:path.join(root,'apps/web/strategy-lab/standalone-entry.js'),name:'TrainingStrategyLab',formats:['iife']}}});
const bundle=(Array.isArray(output)?output[0]:output).output.find(item=>item.type==='chunk').code.replaceAll('</script','<\\/script');
for(const target of targets){
  if(!fs.existsSync(target.path))throw new Error('Missing demo source: '+target.path);
  let html=fs.readFileSync(target.path,'utf8');
  const script=`<!-- STRATEGY_LAB_BUNDLE_START --><script>${bundle}</script><!-- STRATEGY_LAB_BUNDLE_END -->`;
  if(html.includes('<!-- STRATEGY_LAB_BUNDLE_START -->'))html=html.replace(/<!-- STRATEGY_LAB_BUNDLE_START -->[\s\S]*?<!-- STRATEGY_LAB_BUNDLE_END -->/,()=>script);
  else html=html.replace('</body>',()=>script+'\n</body>');
  if(target.kind==='mvp'){
    html=html.replace("['32 NPU / 同卡型','GBS 128 · seq 16K · BF16','MFU 同一 FLOPs / 峰值口径']", "['合成案例 · 2 Rank / PP2','GBS 128 · seq 16K · BF16','先比较步时 · MFU 口径待补']");
    const original="$('#scene').innerHTML=[renderReplay,renderAlignment,renderProbe,renderRL,renderDiff,renderMFU][tab]();";
    const replacement="$('#scene').innerHTML=[0,4,5].includes(tab)?'<strategy-lab step=\"'+({0:0,4:3,5:2}[tab])+'\"></strategy-lab>':[renderReplay,renderAlignment,renderProbe,renderRL,renderDiff,renderMFU][tab]();";
    if(html.includes(original))html=html.replace(original,replacement);
    else if(!html.includes(replacement))throw new Error('MVP render hook changed');
    const reset="if(b.id==='reset'){states[tab]=defaults()[tab];";
    if(html.includes(reset))html=html.replace(reset,"if(b.id==='reset'){if([0,4,5].includes(tab)){document.querySelector('strategy-lab')?.resetCase();return;}states[tab]=defaults()[tab];");
    if(!html.includes('STRATEGY_SHARED_GUIDE'))html=html.replace('function renderWalkthrough(){',`function renderWalkthrough(){
 // STRATEGY_SHARED_GUIDE
 if([0,4,5].includes(tab)){
   const aside=$('#walkthrough');aside.dataset.scene=String(tab);
   aside.innerHTML='<div class="guide-heading"><h2>同一作业，连续做决策</h2></div><h3>01 核对策略范围</h3><p>选择候选，检查 24 层的模块边界。点击格子可指定一个实例；生成我的候选后，核对最坏 Rank 是否仍超预算。</p><h3>02 检查容量峰值</h3><p>切换 Rank、定位峰值或首个预算超限点，查看同一时刻的驻留对象、主机占用与覆盖缺口。</p><h3>03 比较候选与取证</h3><p>加入 swap 开销偏差的合成回放，观察排序变化。也可导出证据模板并导入匹配版本的记录。</p><h3>04 审阅差异和复验要求</h3><p>导出策略差异、分析和验证计划。场景①⑤⑥共用同一案例与候选，不再各自维护一套结果。</p><p class="guide-note">内置案例全部为合成数据。重置请使用闭环中的“重置教学案例”。真实案例通过 JSON 导入；本页不提交训练或写入源文件。</p>';
   return;
 }
`);
  }else if(!html.includes('<!-- STRATEGY_LAB_VIEW -->')){
    const panel='<!-- STRATEGY_LAB_VIEW --><details open style="margin:20px auto;max-width:1440px;padding:0 20px"><summary style="cursor:pointer;padding:10px;font:15px system-ui;color:#3b5191">业务调优闭环 · 策略范围 → 容量 → 候选 → 复验</summary><strategy-lab step="1"></strategy-lab></details>';
    html=html.replace('<main>',match=>match+'\n'+panel);
  }
  if(target.kind==='lifecycle'&&!html.includes('STRATEGY_LEGACY_TEACHING')){
    html=html.replace('<header>','<!-- STRATEGY_LEGACY_TEACHING --><details class="legacy-teaching"><summary>展开原教学动画与接口说明（独立教学单位）</summary><header>');
    html=html.replace('</main>','</details></main>');
    html=html.replace('</head>','<style>main{padding-bottom:24px!important}.legacy-teaching{margin-top:24px}.legacy-teaching>.bottom,.legacy-teaching .bottom{position:static;width:auto;box-shadow:none;margin-top:20px}.legacy-teaching>summary{padding:15px;border:1px solid #e1e6ee;border-radius:8px}</style></head>');
  }
  fs.writeFileSync(target.path,html);
  console.log('Updated strategy view: '+target.path);
}
fs.writeFileSync(path.join(root,'tests/fixtures/strategy-demo-case.json'),JSON.stringify((await import('../packages/config-core/src/strategy-demo-case.js')).createStrategyDemoCase(),null,2)+'\n');
