import { assessTrainingStrategy } from '../../../packages/config-core/src/assess-training-strategy.js';
import { registerStrategyLab } from './strategy-lab.js';
registerStrategyLab(assessTrainingStrategy,'本地纯计算 · 未调用 MCP');
