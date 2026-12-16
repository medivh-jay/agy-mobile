export type TabRoute = 'hub' | 'stream' | 'panel' | 'tools' | 'settings';

export type AuxiliaryView = 'none' | 'review' | 'files' | 'terminal' | 'tasks' | 'artifacts' | 'swarm';

export type ConnectionMode = 'coder-pty' | 'ssh' | 'websocket' | 'ssh-tunnel' | 'lan-bridge';

export type ConnectionStatus = 'connected' | 'connecting' | 'reconnecting' | 'disconnected';

export type AgentRole = 'Orchestrator' | 'Code Worker' | 'Verifier' | 'Browser Tester';

export type AgentStatus = 'running' | 'idle' | 'passed' | 'blocked' | 'paused';

export type McpPolicy = 'ON' | 'Force-Ask' | 'OFF';

export type GlobalSecurityMode = 'Strict Security' | 'Dev Mode' | 'Automated';

export type PermissionMode = 'strict' | 'accept-edits' | 'auto' | 'bypass';
export type ChatFontScale = 'compact' | 'normal' | 'large';

export interface BackgroundTaskItem {
  id: string;
  name: string;
  status: 'running' | 'done';
  pid?: number;
  sizeBytes: number;
  updatedAt: string;
  preview: string;
  logPath: string;
}

export interface FilePreviewResult {
  kind: 'text' | 'image' | 'binary';
  content?: string;
  base64?: string;
  mimeType?: string;
  sizeBytes: number;
  truncated?: boolean;
  message?: string;
}

export type ThinkingEffort = 'low' | 'medium' | 'high' | 'xhigh';

export interface ModelFamilyOption {
  id: string;
  label: string;
  provider: string;
  supportedEfforts: ThinkingEffort[];
  effortModelIds: Partial<Record<ThinkingEffort, string>>;
  standaloneModelId?: string;
}

export interface AcpAuthMethod {
  id: string;
  name: string;
  description?: string;
}

export interface AcpServerInfo {
  name: string;
  version: string;
  protocolVersion: number;
  authMethods: AcpAuthMethod[];
}

export interface CoderPluginConfig {
  enabled: boolean;
  serverUrl: string;
  sessionToken: string;
  autoStartStopped: boolean;
}

export interface CoderAgyProbeResult {
  found: boolean;
  agyBin?: string;
  agyVersion?: string;
  cwd?: string;
  branch?: string;
  error?: string;
  scannedAt: string;
}

export interface CoderWorkspaceItem {
  id: string;
  name: string;
  ownerName: string;
  templateName: string;
  buildStatus: string; // running | stopped | starting | stopping | failed
  agentId?: string;
  agentName?: string;
  agentStatus?: string; // connected | connecting | disconnected | timeout
  directory?: string;
  probe?: CoderAgyProbeResult;
  scanning?: boolean;
}

export interface AgyConversationItem {
  id: string;
  projectId: string;
  title: string;
  preview: string;
  stepCount: number;
  isActive: boolean;
  lastModified: string;
  cwd: string;
}

export interface WorkspaceProject {
  id: string;
  name: string;
  subtitle: string;
  cwd: string;
  branch: string;
  activeWorkers: number;
  status: 'active' | 'idle' | 'review-needed';
  icon: 'code' | 'globe' | 'smartphone' | 'database';
  tokensUsed: number;
  health: number;
  sessionId?: string;
  coderWorkspaceId?: string;
  coderAgentId?: string;
  coderBuildStatus?: string;
  agyVersion?: string;
  agyProjectId?: string;
  conversationCount?: number;
  latestConversationId?: string;
  latestConversationTitle?: string;
  conversations?: AgyConversationItem[];
}

export interface SwarmTemplate {
  id: string;
  label: string;
  icon: 'bug' | 'flask' | 'wrench' | 'database';
  command: string;
  defaultRoles: AgentRole[];
  description: string;
}

export interface AgentDetail {
  id: string;
  name: string;
  role: AgentRole;
  status: AgentStatus;
  progressItems: { id: string; label: string; done: boolean }[];
  testSummary: string;
  logs: string[];
  tokensUsed: number;
  elapsedSeconds: number;
}

export interface StreamToolCallItem {
  id: string;
  name: string;
  summary: string;
  detail?: string;
  status: 'done' | 'running' | 'error';
  output?: string;
}

export interface PromptAttachment {
  id: string;
  kind: 'image' | 'file' | 'audio';
  name: string;
  mimeType: string;
  uri: string;
  base64?: string;
  sizeBytes?: number;
}

export interface ArtifactItem {
  id: string;
  name: string;
  path: string;
  kind: 'markdown' | 'image' | 'other';
  sizeBytes: number;
  updatedAt: string;
}

export interface AgyPluginItem {
  name: string;
  enabled: boolean;
  version: string;
  path: string;
  skills: string[];
  mcpServers: string[];
}

export interface AgyCustomizationItem {
  id: string;
  name: string;
  kind: 'agent' | 'skill' | 'rule' | 'hook';
  path: string;
  description: string;
}

export interface SwarmWorkerItem {
  id: string;
  name: string;
  role: string;
  model: string;
  status: 'working' | 'waiting' | 'stopped' | 'killed';
  task: string;
}

export interface ScheduleItem {
  id: string;
  expression: string;
  prompt: string;
  status: string;
  isDaemon?: boolean;
}

export interface AcpLaunchOptions {
  sandbox: boolean;
  extraDirs: string[];
  agent: string;
}

export interface SshConnectionConfig {
  host: string;
  port: number;
  username: string;
  authType: 'password' | 'key';
  password?: string;
  privateKey?: string;
  passphrase?: string;
}

export interface SavedConnectionProfile {
  id: string;
  name: string;
  type: 'coder' | 'ssh' | 'direct';
  // Coder
  coderServerUrl?: string;
  coderSessionToken?: string;
  coderWorkspaceId?: string;
  coderWorkspaceName?: string;
  // Native SSH
  sshHost?: string;
  sshPort?: number;
  sshUsername?: string;
  sshAuthType?: 'password' | 'key';
  sshPassword?: string;
  sshPrivateKey?: string;
  sshPassphrase?: string;
  // Legacy direct
  mode?: ConnectionMode;
  endpoint?: string;
  token?: string;
  updatedAt: string;
}

export interface QuotaBucket {
  id: string;
  name: string;
  window: string;
  remainingFraction: number;
  resetTime?: string;
  description?: string;
}

export interface QuotaGroup {
  name: string;
  description?: string;
  buckets: QuotaBucket[];
}

export interface StreamEvent {
  id: string;
  timestamp: string;
  agentId: string;
  agentName: string;
  role: AgentRole;
  thoughtSummary: string;
  thinking?: string;
  message: string;
  codeSnippet?: string;
  toolCalls?: StreamToolCallItem[];
  attachments?: PromptAttachment[];
  model?: string;
  tokens?: number;
  statusChip?: {
    label: string;
    tone: 'emerald' | 'blue' | 'amber' | 'coral';
  };
  secondaryChip?: string;
  isUser?: boolean;
  isStreaming?: boolean;
}

export interface GitCommitItem {
  hash: string;
  shortHash: string;
  subject: string;
  author: string;
  date: string;
}

export interface SessionTokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheHitRate: number;
  turns: number;
}

export interface DiffLine {
  id: string;
  oldLine?: number;
  newLine?: number;
  type: 'context' | 'add' | 'del' | 'fold';
  content: string;
  foldedCount?: number;
  foldedLines?: { oldLine: number; newLine: number; content: string }[];
}

export interface DiffFile {
  id: string;
  path: string;
  additions: number;
  deletions: number;
  lines: DiffLine[];
}

export interface AcpPermissionOption {
  optionId: string;
  name: string;
  kind?: string;
}

export interface ApprovalRequest {
  id: string;
  rpcId?: number | string;
  sessionId?: string;
  toolName: string;
  riskLevel: 'high' | 'medium';
  command: string;
  agentName: string;
  rationale: string;
  params: Record<string, unknown>;
  options?: AcpPermissionOption[];
  createdAt: string;
  status: 'pending' | 'approved' | 'denied' | 'forked';
}

export interface McpTool {
  id: string;
  name: string;
  category: 'Core' | 'Database' | 'Web' | 'Git';
  description: string;
  endpointUrl?: string;
  policy: McpPolicy;
  icon: 'terminal' | 'folder' | 'globe' | 'git' | 'database' | 'box';
  callsToday: number;
}

export interface TerminalLine {
  id: string;
  stream: 'stdout' | 'stderr' | 'cmd' | 'sys';
  text: string;
  timestamp: string;
}

export interface TrajectoryNode {
  id: string;
  stage: 'Goal Input' | 'Planning' | 'Tool Calls' | 'Verification';
  title: string;
  agent: AgentRole;
  status: 'done' | 'active' | 'pending';
  durationSec: number;
  tokens: number;
  steps: number;
  detail: string;
}

export interface WorkspaceFileNode {
  id: string;
  path: string;
  name: string;
  type: 'dir' | 'file';
  depth: number;
  gitStatus?: 'modified' | 'active' | 'untracked';
  additions?: number;
  deletions?: number;
}

export interface SwarmConfig {
  goal: string;
  roles: AgentRole[];
  maxIterations: number;
  budgetCapUsd: number;
  securityLevel: GlobalSecurityMode;
}

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: number | string;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: number | string;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export interface JsonRpcNotification {
  jsonrpc: '2.0';
  method: string;
  params: Record<string, unknown>;
}

export interface ProtocolLogEntry {
  id: string;
  direction: 'in' | 'out';
  timestamp: string;
  method: string;
  payload: string;
}
