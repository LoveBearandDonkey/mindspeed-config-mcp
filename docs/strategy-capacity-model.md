# 细粒度策略与容量事件模型 v1

这是输入驱动的纯计算模型，不会读取文件、连接设备或启动训练。

## strategy

策略按实例 ID 或模块类型展开。模块清单须由绑定后端版本的适配器提供 path、计算边界、支持策略与源码依据。
未知对象、重复目标、不支持的策略以及父子区域同时包装均返回差异，不静默覆盖。
当前仓库未实现从任意模型源码推导模块树和 saved tensor 的通用适配器；真实案例必须显式提供清单。

## residency

事件为 [start_ms, end_ms) 驻留区间。对同一 Rank、空间与 storage_id 的重叠区间取最大字节数，避免别名重复计数。
同一时刻设备驻留超过 capacity_bytes-safety_bytes 为预算不足；主机容量按 host_id 汇总同时驻留并去重。
预留池若包含实际张量，不可作为独立增量再次相加。没有分配器块布局时不推断碎片导致的失败。
仅报告事件中首个预算超限点，不能称为真实 allocator 的首个失败申请。

## performance

任务依赖图按最长依赖路径计算步时。每项耗时必须带依据；依赖边负责表达真实串行与重叠关系。
没有资源队列边时，模型不能自动发现传输竞争；不从字节数猜测带宽，不把教学进度换算为毫秒。
证据必须匹配作业指纹、候选版本、后端版本和设备；只有 measured 才是实测。
合成回放可改变示例排序，但不会升级为 calibrated。真实证据的校准范围只覆盖所附样本。
没有 FLOPs 与硬件峰值口径时不输出 MFU；本版按有依据的步时排序，输出下一步验证要求。

## synthetic-workload

内置合成工作负载：24 层、2 Rank、2 micro-batch，每 Rank 合并底座 26 GiB；
每层每微批 Attention 0.5 GiB、MLP 1 GiB。重算保留 15% 边界输入并保留前向与补算瞬时占用；
swap 换出开始后 3 单位才释放设备源，取回提前 4 单位占用设备。主机与设备在拷贝期间重叠。
基准任务 40+55+5 ms；每个重算区域增加 1.2 ms、swap 区域增加 0.5 ms 未隐藏代价。
这些人为数值用于算账与交互回归，绝不代表 FSDPTurbo 或 Megatron 性能。
两后端选择仅更换绑定身份，不乘经验系数、不虚构真实能力差异。

业务依据：mindstudio-2027/planning/1113-训练开发部交流诉求.md 第 1、2、3 项；
交互依据：1113-UX六场景-MVP.html 场景 1、5、6；
接入边界：AI-Development-Toolchain/FSDP Turbo/1113-细粒度容量评估接入规划.md。
框架适配的上游参考（非本合成案例的数值依据）：FSDPTurbo/docs/zh/features/recompute.md、
FSDPTurbo/fsdp_turbo/memory/swap_activation/swap_activation.py；版本必须由实际案例提供。

## 构建与验收

核心入口为 `assessTrainingStrategy`；MCP 工具为 `assess_training_strategy`。
契约独立于旧的训练配置 V1，避免把细粒度清单强塞进旧字段或改变既有容量工具语义。
工作台的“细粒度调优”入口在 MCP 模式调用工具并只渲染 structuredContent；预览模式明确使用本地核心。
独立 HTML 内嵌同一核心与视图，离线可用，不把本地计算称为远端 MCP 调用。

`node tools/build-strategy-contract.mjs` 生成案例 Schema 与无运行时 eval 的浏览器校验器。
`npm run build:strategy-demos` 更新六场景 MVP 和生命周期 HTML 的内嵌资源。
跨仓 HTML 必须存在；缺少任一输入时构建失败，不把旧页面称为更新完成。
`npm run test:strategy` 运行容量、范围、依赖与证据身份测试及 Golden。
修改核心或视图后在 InsightChat 运行 `npm run sync:demo-assets` 和 `npm run verify:demo-assets`。

示例案例保存于 `tests/fixtures/strategy-demo-case.json`，在页面中可直接导入。
证据模板通过候选比较页导出；null 字段必须填为实际记录，模板本身不能作为有效证据导入。
不同来源页面通过导出／导入交换完整案例；同源页面通过存储事件同步。
旧版六层教学动画保留为折叠说明，与新事件模型区分，不将它的 u 单位当成 GiB。

当前交付是可运行的事件计算与决策流程。尚未交付任意真实模型的自动追踪、
后端代码补丁编译器、资源竞争调度器、真实 MFU 预测或训练执行器。
这些输入必须由真实案例与后端适配补齐，界面不会因合成回放而声明实测通过。
