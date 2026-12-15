import { McpTool, ModelFamilyOption, SwarmTemplate, ThinkingEffort } from '../types/acp';

export const THINKING_EFFORT_OPTIONS: {
  key: ThinkingEffort;
  label: string;
  shortLabel: string;
  desc: string;
}[] = [
  { key: 'low', label: '低 (Low)', shortLabel: 'Low', desc: '快速响应，轻量思考' },
  { key: 'medium', label: '中 (Medium)', shortLabel: 'Med', desc: '速度与推理平衡' },
  { key: 'high', label: '高 (High)', shortLabel: 'High', desc: '深度规划与代码分析' },
  { key: 'xhigh', label: '极高 (XHigh)', shortLabel: 'XHigh', desc: '复杂架构与疑难排障' },
];

export function resolveAgyModelSelection(
  families: ModelFamilyOption[],
  familyId: string,
  effort: ThinkingEffort,
): { family: ModelFamilyOption | null; effort: ThinkingEffort; modelId: string; displayLabel: string } {
  const family = families.find((f) => f.id === familyId) ?? families[0] ?? null;
  if (!family) {
    return { family: null, effort, modelId: '', displayLabel: '未加载模型' };
  }
  if (family.standaloneModelId || family.supportedEfforts.length === 0) {
    return {
      family,
      effort,
      modelId: family.standaloneModelId ?? family.id,
      displayLabel: family.label,
    };
  }
  const validEffort = family.supportedEfforts.includes(effort)
    ? effort
    : family.supportedEfforts[family.supportedEfforts.length - 1];
  const modelId = family.effortModelIds[validEffort] ?? `${family.id}-${validEffort}`;
  const effortName = validEffort === 'xhigh' ? 'XHigh' : validEffort[0].toUpperCase() + validEffort.slice(1);
  return {
    family,
    effort: validEffort,
    modelId,
    displayLabel: `${family.label} (${effortName})`,
  };
}

export const ROLE_LABELS: Record<string, string> = {
  Orchestrator: '编排器',
  'Code Worker': '编码节点',
  Verifier: '验证节点',
  'Browser Tester': '浏览器测试',
};

export const SECURITY_MODE_LABELS: Record<string, string> = {
  'Strict Security': '严格安全',
  'Dev Mode': '开发模式',
  Automated: '全自动',
};

export const POLICY_LABELS: Record<string, string> = {
  ON: '已开启',
  'Force-Ask': '需审批',
  OFF: '已关闭',
};

export const STAGE_LABELS: Record<string, string> = {
  'Goal Input': '目标输入',
  Planning: '任务规划',
  'Tool Calls': '工具调用',
  Verification: '结果验证',
};

export const SLASH_COMMANDS = ['/plan', '/grill-me', '/goal', '/swarm', '/diff'] as const;

export const SWARM_TEMPLATES: SwarmTemplate[] = [
  {
    id: 'tpl-fix-bug',
    label: '修复 Bug',
    icon: 'bug',
    command: '/swarm 请复现并定位当前工作区中的故障根因，修复后运行测试验证。',
    defaultRoles: ['Orchestrator', 'Code Worker', 'Verifier'],
    description: '复现故障、定位根因打补丁，并运行单元测试与集成测试。',
  },
  {
    id: 'tpl-auto-test',
    label: '自动测试',
    icon: 'flask',
    command: '/swarm 请为当前工作区核心改动补充边界测试用例并执行测试套件。',
    defaultRoles: ['Orchestrator', 'Verifier', 'Browser Tester'],
    description: '生成边界断言用例并验证测试套件。',
  },
  {
    id: 'tpl-refactor',
    label: '代码重构',
    icon: 'wrench',
    command: '/swarm 请在保持对外接口兼容的前提下优化当前项目模块结构。',
    defaultRoles: ['Orchestrator', 'Code Worker', 'Verifier'],
    description: '在保持对外接口兼容的前提下重构模块边界。',
  },
  {
    id: 'tpl-scan-db',
    label: '扫描数据库',
    icon: 'database',
    command: '/swarm 请以只读方式检查 Schema、迁移脚本与潜在慢查询问题。',
    defaultRoles: ['Orchestrator', 'Verifier'],
    description: '检查 Schema 迁移脚本、索引覆盖率与潜在 N+1 查询。',
  },
];

export const DEFAULT_MCP_TOOLS: McpTool[] = [
  {
    id: 'mcp-shell',
    name: 'Shell 沙箱',
    category: 'Core',
    description: '控制 agy acp 终端命令执行权限',
    policy: 'Force-Ask',
    icon: 'terminal',
    callsToday: 0,
  },
  {
    id: 'mcp-fs',
    name: '文件系统',
    category: 'Core',
    description: '读写工作区源代码文件',
    policy: 'Force-Ask',
    icon: 'folder',
    callsToday: 0,
  },
  {
    id: 'mcp-browser',
    name: 'Web 浏览器',
    category: 'Web',
    description: '无头浏览器与网页检查工具',
    policy: 'OFF',
    icon: 'globe',
    callsToday: 0,
  },
  {
    id: 'mcp-git',
    name: 'Git 管理器',
    category: 'Git',
    description: '分支、Diff 与提交操作',
    policy: 'ON',
    icon: 'git',
    callsToday: 0,
  },
  {
    id: 'mcp-pg',
    name: 'Postgres 数据库',
    category: 'Database',
    description: '外部 HTTP MCP 数据库服务',
    policy: 'OFF',
    icon: 'database',
    callsToday: 0,
  },
  {
    id: 'mcp-docker',
    name: 'Docker 引擎',
    category: 'Core',
    description: '容器编排与测试环境工具',
    policy: 'OFF',
    icon: 'box',
    callsToday: 0,
  },
];
