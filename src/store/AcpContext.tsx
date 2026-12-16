import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';
import { AgyAcpClient } from '../services/acpClient';
import {
  addRemoteMcpServer,
  buildCoderAcpPtyUrl,
  buildCoderPtyHeaders,
  checkoutRemoteGitBranch,
  compactRemoteConversation,
  createCoderProjectDir,
  createRemoteDirectory,
  deleteRemoteConversation,
  discardRemoteGitFile,
  fetchAgyModelsViaPty,
  fetchAgyQuotaViaPty,
  fetchAntigravityTranscript,
  fetchBackgroundTasks,
  fetchCoderGitDiff,
  fetchCoderWorkspaceFiles,
  fetchConversationArtifacts,
  fetchRemoteCommitDiff,
  fetchRemoteCustomizations,
  fetchRemoteGitLog,
  fetchRemoteMcpServers,
  fetchRemotePlugins,
  fetchRemoteSchedules,
  fetchSessionTokenUsage,
  fetchSwarmWorkers,
  groupRawModelsToFamilies,
  inspectRemoteProjectDir,
  installRemotePlugin,
  killRemoteProcess,
  listCoderWorkspaces,
  listRemoteDirectories,
  listRemoteGitBranches,
  listWorkspaceDirectory,
  loginCoderWithPassword,
  normalizeCoderBaseUrl,
  previewAbsoluteFile,
  previewRemoteWorkspaceFile,
  readBackgroundTaskLog,
  readRemoteFileChunkBase64,
  readRemoteFileContent,
  RemoteDirEntry,
  removeRemoteMcpServer,
  runAgyCliCommand,
  runCoderPtyCommand,
  saveRemoteWorkspaceFile,
  scanAntigravityProjects,
  scanWorkspaceForAgy,
  startCoderWorkspace,
  statRemoteFile,
  syncRemoteToolPermissionSetting,
  toggleRemoteMcpServer,
  toggleRemotePlugin,
  uninstallRemotePlugin,
} from '../services/coderClient';
import {
  abortNativeLocalDownload,
  appendNativeLocalDownloadBase64,
  beginNativeLocalDownload,
  buildSshAcpCommand,
  downloadSftpFileToDownloads,
  finishNativeLocalDownload,
  getActiveSshConfig,
  setActiveSshConfig,
  SSH_VIRTUAL_AGENT_ID,
  SSH_VIRTUAL_BASE_URL,
  SSH_VIRTUAL_TOKEN,
} from '../services/sshClient';
import {
  resolveAgyModelSelection,
  SECURITY_MODE_LABELS,
} from '../services/presets';
import {
  AcpLaunchOptions,
  AcpPermissionOption,
  AcpServerInfo,
  AgentDetail,
  AgyConversationItem,
  AgyCustomizationItem,
  AgyPluginItem,
  ApprovalRequest,
  ArtifactItem,
  AuxiliaryView,
  BackgroundTaskItem,
  ChatFontScale,
  CoderPluginConfig,
  CoderWorkspaceItem,
  ConnectionMode,
  ConnectionStatus,
  DiffFile,
  FilePreviewResult,
  GitCommitItem,
  GlobalSecurityMode,
  JsonRpcNotification,
  JsonRpcRequest,
  McpPolicy,
  McpTool,
  ModelFamilyOption,
  PermissionMode,
  PromptAttachment,
  ProtocolLogEntry,
  QuotaGroup,
  SavedConnectionProfile,
  ScheduleItem,
  SessionTokenUsage,
  SshConnectionConfig,
  StreamEvent,
  SwarmConfig,
  SwarmTemplate,
  SwarmWorkerItem,
  TabRoute,
  TerminalLine,
  ThinkingEffort,
  TrajectoryNode,
  WorkspaceFileNode,
  WorkspaceProject,
} from '../types/acp';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'emerald' | 'blue' | 'danger' | 'amber';
}

const CODER_STORAGE_KEY = 'agy_coder_plugin_cfg_v1';
const LAST_CONN_STORAGE_KEY = 'agy_last_connection_v1';
const PERMISSION_MODE_STORAGE_KEY = 'agy_permission_mode_v1';
const SHOW_THINKING_STORAGE_KEY = 'agy_show_thinking_v1';
const LAUNCH_OPTS_STORAGE_KEY = 'agy_launch_opts_v1';
const MODEL_PREF_STORAGE_KEY = 'agy_model_pref_v1';
const CHAT_FONT_SCALE_STORAGE_KEY = 'agy_chat_font_scale_v1';
const SAVED_CONNECTIONS_STORAGE_KEY = 'agy_saved_connections_v1';

interface StoredModelPreference {
  familyId: string;
  effort: ThinkingEffort;
  modelId: string;
  label?: string;
}

interface StoredLastConnection {
  mode: ConnectionMode;
  endpoint?: string;
  token?: string;
  coderWorkspaceId?: string;
  profileId?: string;
}

async function loadStoredJson<T>(key: string): Promise<T | null> {
  try {
    if (Platform.OS === 'web') {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
      return raw ? (JSON.parse(raw) as T) : null;
    }
    const raw = await SecureStore.getItemAsync(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function saveStoredJson(key: string, val: unknown): Promise<void> {
  try {
    const raw = JSON.stringify(val);
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, raw);
      return;
    }
    await SecureStore.setItemAsync(key, raw);
  } catch {
    // ignore storage errors
  }
}

const loadStoredCoderConfig = () => loadStoredJson<CoderPluginConfig>(CODER_STORAGE_KEY);
const saveStoredCoderConfig = (cfg: CoderPluginConfig) => saveStoredJson(CODER_STORAGE_KEY, cfg);

interface AcpContextValue {
  // Navigation & Overlays
  activeTab: TabRoute;
  setActiveTab: (tab: TabRoute) => void;
  auxiliaryView: AuxiliaryView;
  setAuxiliaryView: (view: AuxiliaryView) => void;
  selectedAgentId: string | null;
  openAgentSheet: (agentId: string) => void;
  closeAgentSheet: () => void;
  isSwarmSheetOpen: boolean;
  openSwarmSheet: (presetGoal?: string) => void;
  closeSwarmSheet: () => void;
  swarmPresetGoal: string;
  isCoderSheetOpen: boolean;
  openCoderSheet: () => void;
  closeCoderSheet: () => void;
  isModelSheetOpen: boolean;
  openModelSheet: () => void;
  closeModelSheet: () => void;
  isFolderPickerOpen: boolean;
  openFolderPicker: () => void;
  closeFolderPicker: () => void;
  isConversationSheetOpen: boolean;
  openConversationSheet: () => void;
  closeConversationSheet: () => void;
  draftInput: string;
  setDraftInput: (text: string) => void;
  draftAttachments: PromptAttachment[];
  addAttachments: (items: PromptAttachment[]) => void;
  removeAttachment: (id: string) => void;
  clearAttachments: () => void;
  inspectApproval: ApprovalRequest | null;
  setInspectApproval: (req: ApprovalRequest | null) => void;
  toast: ToastMessage | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;

  // Coder Plugin
  coderConfig: CoderPluginConfig;
  coderWorkspaces: CoderWorkspaceItem[];
  isCoderLoading: boolean;
  activeCoderAgentId: string | null;
  saveCoderConfig: (next: Partial<CoderPluginConfig>) => Promise<void>;
  loginCoderAccount: (serverUrl: string, email: string, password: string) => Promise<void>;
  refreshCoderWorkspaces: (overrideCfg?: CoderPluginConfig) => Promise<CoderWorkspaceItem[]>;
  startCoderWorkspaceAction: (workspaceId: string) => Promise<void>;
  connectCoderWorkspace: (wsItem: CoderWorkspaceItem) => Promise<void>;

  // Connection & Settings
  connectionMode: ConnectionMode;
  endpoint: string;
  activeModel: string;
  activeModelFamilyId: string;
  activeModelId: string;
  thinkingEffort: ThinkingEffort;
  modelFamilies: ModelFamilyOption[];
  isLoadingModels: boolean;
  refreshAgyModels: () => Promise<void>;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  latencyMs: number;
  serverInfo: AcpServerInfo | null;
  authRequired: boolean;
  activeSessionId: string | null;
  hapticsEnabled: boolean;
  showThinking: boolean;
  setShowThinking: (v: boolean) => void;
  chatFontScale: ChatFontScale;
  setChatFontScale: (scale: ChatFontScale) => void;
  clearLocalPreferences: () => Promise<void>;
  quotaGroups: QuotaGroup[];
  isLoadingQuota: boolean;
  refreshQuota: () => Promise<void>;
  sessionUsage: SessionTokenUsage | null;
  refreshSessionUsage: (convId?: string) => Promise<void>;
  setActiveModel: (model: string) => void;
  applyModelAndEffort: (familyId: string, effort: ThinkingEffort) => Promise<void>;
  setHapticsEnabled: (v: boolean) => void;
  updateConnection: (mode: ConnectionMode, endpoint: string, token?: string) => void;
  savedConnections: SavedConnectionProfile[];
  activeProfileId: string | null;
  saveConnectionProfile: (
    profile: Omit<SavedConnectionProfile, 'id' | 'updatedAt'> & { id?: string },
  ) => Promise<SavedConnectionProfile>;
  deleteConnectionProfile: (id: string) => Promise<void>;
  connectSavedProfile: (id: string) => Promise<void>;
  reconnect: () => void;
  authenticateAcp: (methodId: string) => Promise<void>;
  refreshWorkspaceData: () => Promise<void>;
  protocolLogs: ProtocolLogEntry[];

  // Domain State (100% Real Data)
  workspaces: WorkspaceProject[];
  activeWorkspaceId: string;
  activeWorkspace: WorkspaceProject | null;
  dailyTokens: Record<string, number>;
  selectWorkspace: (id: string) => void;
  selectConversation: (conv: AgyConversationItem) => Promise<void>;
  createNewProject: (name: string) => Promise<void>;
  selectFolderAsProject: (dirPath: string) => Promise<void>;
  browseRemoteDirectories: (dirPath?: string) => Promise<{ currentPath: string; parentPath: string | null; dirs: RemoteDirEntry[] }>;
  createRemoteFolder: (parentDir: string, folderName: string) => Promise<string>;
  startNewConversation: () => void;
  activeSwarmCount: number;
  agents: Record<string, AgentDetail>;
  streamEvents: StreamEvent[];
  diffFiles: DiffFile[];
  approvals: ApprovalRequest[];
  pendingApprovals: ApprovalRequest[];
  mcpTools: McpTool[];
  isLoadingMcp: boolean;
  refreshRemoteMcpServers: () => Promise<void>;
  addMcpServer: (name: string, target: string, transport: 'http' | 'stdio') => Promise<void>;
  removeMcpServer: (name: string) => Promise<void>;
  plugins: AgyPluginItem[];
  isLoadingPlugins: boolean;
  refreshPlugins: () => Promise<void>;
  togglePlugin: (name: string, enable: boolean) => Promise<void>;
  installPlugin: (target: string) => Promise<void>;
  uninstallPlugin: (name: string) => Promise<void>;
  customizations: AgyCustomizationItem[];
  refreshCustomizations: () => Promise<void>;
  artifacts: ArtifactItem[];
  isLoadingArtifacts: boolean;
  refreshArtifacts: (convId?: string) => Promise<void>;
  previewArtifact: (absPath: string) => Promise<FilePreviewResult>;
  swarmWorkers: SwarmWorkerItem[];
  refreshSwarmWorkers: () => Promise<void>;
  schedules: ScheduleItem[];
  refreshSchedules: () => Promise<void>;
  killTask: (pid: number) => Promise<void>;
  acpLaunchOptions: AcpLaunchOptions;
  updateAcpLaunchOptions: (next: Partial<AcpLaunchOptions>) => Promise<void>;
  runAgyMaintenance: (action: 'update' | 'rc-status' | 'rc-start' | 'rc-stop' | 'logout') => Promise<string>;
  isStreaming: boolean;
  cancelCurrentPrompt: () => Promise<void>;
  forkCurrentConversation: () => Promise<void>;
  deleteConversation: (convId: string) => Promise<void>;
  compactConversation: (convId: string) => Promise<void>;
  gitBranches: string[];
  currentGitBranch: string;
  gitCommits: GitCommitItem[];
  isLoadingCommits: boolean;
  refreshGitCommits: () => Promise<void>;
  loadCommitDiff: (commitHash: string) => Promise<DiffFile[]>;
  refreshGitBranches: () => Promise<void>;
  checkoutGitBranch: (branch: string) => Promise<void>;
  discardGitFile: (relPath: string) => Promise<void>;
  saveWorkspaceFile: (relPath: string, content: string) => Promise<void>;
  permissionMode: PermissionMode;
  setPermissionMode: (mode: PermissionMode) => Promise<void>;
  backgroundTasks: BackgroundTaskItem[];
  isLoadingTasks: boolean;
  refreshBackgroundTasks: (convId?: string) => Promise<void>;
  readTaskLog: (logPath: string) => Promise<string>;
  globalSecurityMode: GlobalSecurityMode;
  terminalLines: TerminalLine[];
  trajectory: TrajectoryNode[];
  files: WorkspaceFileNode[];

  // Actions
  launchTemplate: (template: SwarmTemplate) => void;
  launchCustomSwarm: (config: SwarmConfig) => void;
  sendCommand: (text: string, overrideAttachments?: PromptAttachment[]) => void;
  triggerAgentAction: (agentId: string, action: 'rerun' | 'pause' | 'view-log') => void;
  resolveApproval: (id: string, decision: 'approved' | 'denied' | 'forked') => void;
  cycleMcpToolPolicy: (toolId: string) => void;
  toggleMcpTool: (toolId: string) => void;
  setGlobalSecurityMode: (mode: GlobalSecurityMode) => void;
  applyMcpSettings: () => void;
  runTerminalCommand: (cmd: string) => void;
  readWorkspaceFile: (relPath: string) => Promise<string>;
  downloadWorkspaceFile: (relPath: string, onProgress?: (percent: number) => void) => Promise<boolean>;
  browseWorkspaceDirectory: (relSubDir?: string) => Promise<WorkspaceFileNode[]>;
  previewWorkspaceFile: (relPath: string) => Promise<FilePreviewResult>;
  createWorkspaceFile: (fileName: string) => void;
  commitWorkspaceDiff: (customMessage?: string) => void;
  triggerHaptic: (style?: 'light' | 'medium' | 'success' | 'error') => void;
}

const AcpContext = createContext<AcpContextValue | null>(null);

function nowTime(): string {
  return new Date().toTimeString().slice(0, 5);
}

function nowFullTime(): string {
  return new Date().toTimeString().slice(0, 8);
}

const DEFAULT_AGENT_ID = 'agent-acp-main';

function createInitialAgent(): AgentDetail {
  return {
    id: DEFAULT_AGENT_ID,
    name: 'Antigravity ACP',
    role: 'Orchestrator',
    status: 'idle',
    progressItems: [],
    testSummary: '等待任务指令',
    logs: [],
    tokensUsed: 0,
    elapsedSeconds: 0,
  };
}

export const AcpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const clientRef = useRef<AgyAcpClient>(
    new AgyAcpClient({
      mode: 'websocket',
      endpoint: 'ws://127.0.0.1:4242/acp',
    }),
  );

  // Navigation & overlays
  const [activeTab, setActiveTab] = useState<TabRoute>('hub');
  const [auxiliaryView, setAuxiliaryViewState] = useState<AuxiliaryView>('review');
  const setAuxiliaryView = useCallback((view: AuxiliaryView) => {
    if (view === 'none') {
      setActiveTab('stream');
      return;
    }
    setAuxiliaryViewState(view);
    setActiveTab('panel');
  }, []);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [isSwarmSheetOpen, setIsSwarmSheetOpen] = useState(false);
  const [swarmPresetGoal, setSwarmPresetGoal] = useState('');
  const [isCoderSheetOpen, setIsCoderSheetOpen] = useState(false);
  const [isModelSheetOpen, setIsModelSheetOpen] = useState(false);
  const [isFolderPickerOpen, setIsFolderPickerOpen] = useState(false);
  const [isConversationSheetOpen, setIsConversationSheetOpen] = useState(false);
  const [draftInput, setDraftInput] = useState('');
  const [draftAttachments, setDraftAttachments] = useState<PromptAttachment[]>([]);
  const draftAttachmentsRef = useRef<PromptAttachment[]>([]);
  draftAttachmentsRef.current = draftAttachments;
  const [inspectApproval, setInspectApproval] = useState<ApprovalRequest | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Coder Plugin State
  const [coderConfig, setCoderConfig] = useState<CoderPluginConfig>({
    enabled: false,
    serverUrl: '',
    sessionToken: '',
    autoStartStopped: true,
  });
  const [coderWorkspaces, setCoderWorkspaces] = useState<CoderWorkspaceItem[]>([]);
  const [isCoderLoading, setIsCoderLoading] = useState(false);
  const [activeCoderAgentId, setActiveCoderAgentId] = useState<string | null>(null);
  const activeCoderCwdRef = useRef<string | undefined>(undefined);
  const coderConfigRef = useRef<CoderPluginConfig>(coderConfig);
  coderConfigRef.current = coderConfig;

  // Connection & settings
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('websocket');
  const [endpoint, setEndpoint] = useState('ws://127.0.0.1:4242/acp');
  const [savedConnections, setSavedConnections] = useState<SavedConnectionProfile[]>([]);
  const savedConnectionsRef = useRef<SavedConnectionProfile[]>([]);
  savedConnectionsRef.current = savedConnections;
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [activeModelFamilyId, setActiveModelFamilyId] = useState('');
  const [thinkingEffort, setThinkingEffort] = useState<ThinkingEffort>('high');
  const thinkingEffortRef = useRef<ThinkingEffort>('high');
  thinkingEffortRef.current = thinkingEffort;
  const activeModelFamilyIdRef = useRef('');
  activeModelFamilyIdRef.current = activeModelFamilyId;
  const [activeModel, setActiveModel] = useState('未加载模型');
  const activeModelRef = useRef('未加载模型');
  activeModelRef.current = activeModel;
  const [activeModelId, setActiveModelId] = useState('');
  const [modelFamilies, setModelFamilies] = useState<ModelFamilyOption[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const activeModelIdRef = useRef('');
  activeModelIdRef.current = activeModelId;
  const activeAgyBinRef = useRef('agy');
  const modelFamiliesRef = useRef<ModelFamilyOption[]>([]);
  modelFamiliesRef.current = modelFamilies;
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState(0);
  const [serverInfo, setServerInfo] = useState<AcpServerInfo | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [showThinking, setShowThinkingState] = useState(true);
  const [chatFontScale, setChatFontScaleState] = useState<ChatFontScale>('normal');
  const [quotaGroups, setQuotaGroups] = useState<QuotaGroup[]>([]);
  const [isLoadingQuota, setIsLoadingQuota] = useState(false);
  const [sessionUsage, setSessionUsage] = useState<SessionTokenUsage | null>(null);
  const [protocolLogs, setProtocolLogs] = useState<ProtocolLogEntry[]>([]);

  // Real Domain State
  const [workspaces, setWorkspaces] = useState<WorkspaceProject[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [dailyTokens, setDailyTokens] = useState<Record<string, number>>({});
  const [agents, setAgents] = useState<Record<string, AgentDetail>>({
    [DEFAULT_AGENT_ID]: createInitialAgent(),
  });
  const [streamEvents, setStreamEvents] = useState<StreamEvent[]>([]);
  const [diffFiles, setDiffFiles] = useState<DiffFile[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [mcpTools, setMcpTools] = useState<McpTool[]>([]);
  const [isLoadingMcp, setIsLoadingMcp] = useState(false);
  const [plugins, setPlugins] = useState<AgyPluginItem[]>([]);
  const [isLoadingPlugins, setIsLoadingPlugins] = useState(false);
  const [customizations, setCustomizations] = useState<AgyCustomizationItem[]>([]);
  const [artifacts, setArtifacts] = useState<ArtifactItem[]>([]);
  const [isLoadingArtifacts, setIsLoadingArtifacts] = useState(false);
  const [swarmWorkers, setSwarmWorkers] = useState<SwarmWorkerItem[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const isStreamingRef = useRef(false);
  isStreamingRef.current = isStreaming;
  const activeWorkspaceIdRef = useRef('');
  activeWorkspaceIdRef.current = activeWorkspaceId;
  const [gitBranches, setGitBranches] = useState<string[]>([]);
  const [currentGitBranch, setCurrentGitBranch] = useState('');
  const [gitCommits, setGitCommits] = useState<GitCommitItem[]>([]);
  const [isLoadingCommits, setIsLoadingCommits] = useState(false);
  const [acpLaunchOptions, setAcpLaunchOptionsState] = useState<AcpLaunchOptions>({
    sandbox: false,
    extraDirs: [],
    agent: '',
  });
  const acpLaunchOptionsRef = useRef<AcpLaunchOptions>(acpLaunchOptions);
  acpLaunchOptionsRef.current = acpLaunchOptions;
  const [permissionMode, setPermissionModeState] = useState<PermissionMode>('strict');
  const permissionModeRef = useRef<PermissionMode>('strict');
  permissionModeRef.current = permissionMode;
  const [backgroundTasks, setBackgroundTasks] = useState<BackgroundTaskItem[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [globalSecurityMode, setGlobalSecurityModeState] = useState<GlobalSecurityMode>('Strict Security');
  const [terminalLines, setTerminalLines] = useState<TerminalLine[]>([]);
  const [trajectory, setTrajectory] = useState<TrajectoryNode[]>([]);
  const [files, setFiles] = useState<WorkspaceFileNode[]>([]);

  const activeSessionRef = useRef<string | null>(null);
  const autoReconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const hasEverConnectedRef = useRef(false);
  const lastCoderWsItemRef = useRef<CoderWorkspaceItem | null>(null);
  const connectionStatusRef = useRef<ConnectionStatus>(connectionStatus);
  connectionStatusRef.current = connectionStatus;
  const lastPromptRef = useRef<string>('');
  const activeStreamMsgIdRef = useRef<string | null>(null);
  const suppressReplayRef = useRef<boolean>(false);
  const connectionModeRef = useRef<ConnectionMode>(connectionMode);
  connectionModeRef.current = connectionMode;
  const activeCoderAgentRef = useRef<string | null>(activeCoderAgentId);
  activeCoderAgentRef.current = activeCoderAgentId;
  const lastSshProfileRef = useRef<SavedConnectionProfile | null>(null);
  const connectSshProfileRef = useRef<(p: SavedConnectionProfile) => Promise<void>>(async () => undefined);

  const isRemoteShell = () =>
    connectionModeRef.current === 'coder-pty' || connectionModeRef.current === 'ssh';

  const getExecCfg = () =>
    connectionModeRef.current === 'ssh'
      ? { serverUrl: SSH_VIRTUAL_BASE_URL, sessionToken: SSH_VIRTUAL_TOKEN }
      : coderConfigRef.current;

  const triggerHaptic = useCallback(
    (style: 'light' | 'medium' | 'success' | 'error' = 'light') => {
      if (!hapticsEnabled || Platform.OS === 'web') return;
      try {
        if (style === 'success') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else if (style === 'error') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } else if (style === 'medium') {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        } else {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
      } catch {
        // Ignore on unsupported devices
      }
    },
    [hapticsEnabled],
  );

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'emerald') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ id: String(Date.now()), text, tone });
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const appendTerminal = useCallback((stream: TerminalLine['stream'], text: string) => {
    setTerminalLines((prev) => [
      ...prev.slice(-200),
      {
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        stream,
        text,
        timestamp: nowFullTime(),
      },
    ]);
  }, []);

  const persistConnections = useCallback((next: SavedConnectionProfile[]) => {
    savedConnectionsRef.current = next;
    setSavedConnections(next);
    saveStoredJson(SAVED_CONNECTIONS_STORAGE_KEY, next);
  }, []);

  const saveConnectionProfile = useCallback(
    async (
      input: Omit<SavedConnectionProfile, 'id' | 'updatedAt'> & { id?: string },
    ): Promise<SavedConnectionProfile> => {
      const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const normalized: SavedConnectionProfile = {
        ...input,
        id: input.id || `conn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name:
          input.name.trim() ||
          (input.type === 'coder'
            ? input.coderWorkspaceName || 'Coder 连接'
            : input.type === 'ssh'
              ? `${input.sshUsername || 'root'}@${input.sshHost || 'ssh'}`
              : input.endpoint || '直连 ACP'),
        coderServerUrl: input.coderServerUrl ? normalizeCoderBaseUrl(input.coderServerUrl) : undefined,
        updatedAt: now,
      };
      const cur = savedConnectionsRef.current;
      const idx = cur.findIndex((p) => p.id === normalized.id);
      const next = idx >= 0 ? cur.map((p, i) => (i === idx ? normalized : p)) : [normalized, ...cur];
      persistConnections(next);
      return normalized;
    },
    [persistConnections],
  );

  const deleteConnectionProfile = useCallback(
    async (id: string) => {
      const next = savedConnectionsRef.current.filter((p) => p.id !== id);
      persistConnections(next);
      if (activeProfileId === id) setActiveProfileId(null);
      triggerHaptic('medium');
      showToast('已删除保存的连接', 'amber');
    },
    [activeProfileId, persistConnections, showToast, triggerHaptic],
  );

  const mapCoderWorkspacesToProjects = useCallback((items: CoderWorkspaceItem[]): WorkspaceProject[] => {
    return items.map((item) => ({
      id: `coder-${item.id}`,
      name: item.name,
      subtitle: item.probe?.found
        ? `Coder · agy ${item.probe.agyVersion ?? '已就绪'}`
        : `${item.templateName} · ${item.buildStatus === 'running' ? '运行中' : item.buildStatus}`,
      cwd: item.probe?.cwd || item.directory || '/home/coder',
      branch: item.probe?.branch || item.agentName || 'main',
      activeWorkers: item.buildStatus === 'running' ? 1 : 0,
      status: item.probe?.found ? 'active' : item.buildStatus === 'running' ? 'active' : 'idle',
      icon: 'code',
      tokensUsed: 0,
      health: item.buildStatus === 'running' ? 100 : 0,
      coderWorkspaceId: item.id,
      coderAgentId: item.agentId,
      coderBuildStatus: item.buildStatus,
      agyVersion: item.probe?.agyVersion,
    }));
  }, []);

  const refreshCoderWorkspaces = useCallback(
    async (overrideCfg?: CoderPluginConfig) => {
      const cfg = overrideCfg ?? coderConfigRef.current;
      if (!cfg.enabled || !cfg.serverUrl.trim() || !cfg.sessionToken.trim()) return [];
      setIsCoderLoading(true);
      try {
        const list = await listCoderWorkspaces(cfg.serverUrl, cfg.sessionToken);
        setCoderWorkspaces((prev) => {
          const prevMap = new Map(prev.map((p) => [p.id, p]));
          const merged = list.map((item) => ({
            ...item,
            probe: prevMap.get(item.id)?.probe,
          }));
          setWorkspaces((curWs) => (curWs.some((w) => w.id.startsWith('agyproj-')) ? curWs : mapCoderWorkspacesToProjects(merged)));
          return merged;
        });
        return list;
      } catch (err) {
        showToast(err instanceof Error ? err.message : '拉取 Coder Workspaces 失败', 'danger');
        return [];
      } finally {
        setIsCoderLoading(false);
      }
    },
    [mapCoderWorkspacesToProjects, showToast],
  );

  const saveCoderConfig = useCallback(
    async (next: Partial<CoderPluginConfig>) => {
      const merged: CoderPluginConfig = {
        ...coderConfigRef.current,
        ...next,
        serverUrl: next.serverUrl !== undefined ? normalizeCoderBaseUrl(next.serverUrl) : coderConfigRef.current.serverUrl,
      };
      setCoderConfig(merged);
      await saveStoredCoderConfig(merged);
      if (merged.enabled && merged.serverUrl && merged.sessionToken) {
        await refreshCoderWorkspaces(merged);
      } else if (!merged.enabled) {
        showToast('已停用 Coder 连接插件', 'amber');
      }
    },
    [refreshCoderWorkspaces, showToast],
  );

  const loginCoderAccount = useCallback(
    async (serverUrl: string, email: string, password: string) => {
      setIsCoderLoading(true);
      try {
        const normalizedUrl = normalizeCoderBaseUrl(serverUrl);
        const token = await loginCoderWithPassword(normalizedUrl, email, password);
        triggerHaptic('success');
        showToast('Coder 登录成功，已自动保存 Token', 'emerald');
        await saveCoderConfig({
          enabled: true,
          serverUrl: normalizedUrl,
          sessionToken: token,
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Coder 登录失败', 'danger');
      } finally {
        setIsCoderLoading(false);
      }
    },
    [saveCoderConfig, showToast, triggerHaptic],
  );

  const startCoderWorkspaceAction = useCallback(
    async (workspaceId: string) => {
      const cfg = coderConfigRef.current;
      if (!cfg.serverUrl || !cfg.sessionToken) return;
      triggerHaptic('medium');
      try {
        await startCoderWorkspace(cfg.serverUrl, cfg.sessionToken, workspaceId);
        showToast('已发送启动指令，正在唤醒 Coder Workspace...', 'blue');
        setTimeout(() => {
          refreshCoderWorkspaces();
        }, 3500);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '启动 Workspace 失败', 'danger');
      }
    },
    [refreshCoderWorkspaces, showToast, triggerHaptic],
  );

  const setShowThinking = useCallback((v: boolean) => {
    setShowThinkingState(v);
    saveStoredJson(SHOW_THINKING_STORAGE_KEY, v);
  }, []);

  const setChatFontScale = useCallback((scale: ChatFontScale) => {
    setChatFontScaleState(scale);
    saveStoredJson(CHAT_FONT_SCALE_STORAGE_KEY, scale);
  }, []);

  const clearLocalPreferences = useCallback(async () => {
    const keys = [
      PERMISSION_MODE_STORAGE_KEY,
      SHOW_THINKING_STORAGE_KEY,
      LAUNCH_OPTS_STORAGE_KEY,
      MODEL_PREF_STORAGE_KEY,
      CHAT_FONT_SCALE_STORAGE_KEY,
    ];
    for (const k of keys) {
      try {
        if (Platform.OS === 'web') {
          if (typeof localStorage !== 'undefined') localStorage.removeItem(k);
        } else {
          await SecureStore.deleteItemAsync(k);
        }
      } catch {
        // ignore
      }
    }
    setShowThinkingState(true);
    setChatFontScaleState('normal');
    setPermissionModeState('strict');
    permissionModeRef.current = 'strict';
    setAcpLaunchOptionsState({ sandbox: false, extraDirs: [], agent: '' });
    acpLaunchOptionsRef.current = { sandbox: false, extraDirs: [], agent: '' };
    setProtocolLogs([]);
    triggerHaptic('medium');
    showToast('已重置本地偏好与日志缓存（连接凭证已保留）', 'emerald');
  }, [showToast, triggerHaptic]);

  const addAttachments = useCallback((items: PromptAttachment[]) => {
    if (items.length === 0) return;
    setDraftAttachments((prev) => [...prev, ...items].slice(0, 8));
  }, []);

  const removeAttachment = useCallback((id: string) => {
    setDraftAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const clearAttachments = useCallback(() => setDraftAttachments([]), []);

  const openConversationSheet = useCallback(() => {
    triggerHaptic('light');
    setIsConversationSheetOpen(true);
  }, [triggerHaptic]);

  const closeConversationSheet = useCallback(() => setIsConversationSheetOpen(false), []);

  const refreshQuota = useCallback(async () => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    if (!cfg.serverUrl || !cfg.sessionToken) return;
    setIsLoadingQuota(true);
    try {
      const groups = await fetchAgyQuotaViaPty(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        activeAgyBinRef.current || 'agy',
      );
      if (groups.length > 0) setQuotaGroups(groups);
    } catch {
      // ignore transient errors
    } finally {
      setIsLoadingQuota(false);
    }
  }, []);

  const refreshSessionUsage = useCallback(async (overrideConvId?: string) => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    const cid = overrideConvId ?? activeSessionRef.current;
    if (!cfg.serverUrl || !cfg.sessionToken || !cid) {
      setSessionUsage(null);
      return;
    }
    try {
      const usage = await fetchSessionTokenUsage(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        cid,
      );
      if (usage) setSessionUsage(usage);
    } catch {
      // ignore
    }
  }, []);

  const refreshRemoteMcpServers = useCallback(async () => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    if (!cfg.serverUrl || !cfg.sessionToken) return;
    setIsLoadingMcp(true);
    try {
      const list = await fetchRemoteMcpServers(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        activeAgyBinRef.current || 'agy',
      );
      setMcpTools(list);
    } catch {
      // ignore transient errors
    } finally {
      setIsLoadingMcp(false);
    }
  }, []);

  const addMcpServer = useCallback(
    async (name: string, target: string, transport: 'http' | 'stdio') => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) {
        showToast('请先连接 Coder Workspace', 'amber');
        return;
      }
      const cfg = getExecCfg();
      try {
        await addRemoteMcpServer(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          activeAgyBinRef.current || 'agy',
          name,
          target,
          transport,
        );
        triggerHaptic('success');
        showToast(`已添加 MCP：${name}`, 'emerald');
        await refreshRemoteMcpServers();
      } catch (err) {
        showToast(`添加 MCP 失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [refreshRemoteMcpServers, showToast, triggerHaptic],
  );

  const removeMcpServer = useCallback(
    async (name: string) => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) return;
      const cfg = getExecCfg();
      try {
        await removeRemoteMcpServer(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          activeAgyBinRef.current || 'agy',
          name,
        );
        triggerHaptic('medium');
        showToast(`已移除 MCP：${name}`, 'amber');
        await refreshRemoteMcpServers();
      } catch (err) {
        showToast(`移除 MCP 失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [refreshRemoteMcpServers, showToast, triggerHaptic],
  );

  const refreshPlugins = useCallback(async () => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    if (!cfg.serverUrl || !cfg.sessionToken) return;
    setIsLoadingPlugins(true);
    try {
      const list = await fetchRemotePlugins(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        activeAgyBinRef.current || 'agy',
      );
      setPlugins(list);
    } catch {
      // ignore
    } finally {
      setIsLoadingPlugins(false);
    }
  }, []);

  const togglePlugin = useCallback(
    async (name: string, enable: boolean) => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) return;
      const cfg = getExecCfg();
      setPlugins((prev) => prev.map((p) => (p.name === name ? { ...p, enabled: enable } : p)));
      try {
        await toggleRemotePlugin(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          activeAgyBinRef.current || 'agy',
          name,
          enable,
        );
        triggerHaptic('light');
        showToast(`已${enable ? '启用' : '停用'}插件：${name}`, enable ? 'emerald' : 'amber');
      } catch (err) {
        showToast(`操作插件失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
        refreshPlugins();
      }
    },
    [refreshPlugins, showToast, triggerHaptic],
  );

  const installPlugin = useCallback(
    async (target: string) => {
      if (!isRemoteShell() || !activeCoderAgentRef.current || !target.trim()) return;
      const cfg = getExecCfg();
      try {
        await installRemotePlugin(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          activeAgyBinRef.current || 'agy',
          target.trim(),
        );
        triggerHaptic('success');
        showToast(`已安装插件：${target.trim()}`, 'emerald');
        await refreshPlugins();
      } catch (err) {
        showToast(`安装插件失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [refreshPlugins, showToast, triggerHaptic],
  );

  const uninstallPlugin = useCallback(
    async (name: string) => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) return;
      const cfg = getExecCfg();
      try {
        await uninstallRemotePlugin(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          activeAgyBinRef.current || 'agy',
          name,
        );
        triggerHaptic('medium');
        showToast(`已卸载插件：${name}`, 'amber');
        await refreshPlugins();
      } catch (err) {
        showToast(`卸载插件失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [refreshPlugins, showToast, triggerHaptic],
  );

  const refreshCustomizations = useCallback(async () => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    if (!cfg.serverUrl || !cfg.sessionToken) return;
    try {
      const list = await fetchRemoteCustomizations(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        activeAgyBinRef.current || 'agy',
        activeCoderCwdRef.current || '',
      );
      setCustomizations(list);
    } catch {
      // ignore
    }
  }, []);

  const refreshArtifacts = useCallback(async (overrideConvId?: string) => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    if (!cfg.serverUrl || !cfg.sessionToken) return;
    setIsLoadingArtifacts(true);
    try {
      const list = await fetchConversationArtifacts(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        overrideConvId ?? activeSessionRef.current ?? undefined,
      );
      setArtifacts(list);
    } catch {
      // ignore
    } finally {
      setIsLoadingArtifacts(false);
    }
  }, []);

  const previewArtifact = useCallback(async (absPath: string): Promise<FilePreviewResult> => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) {
      return { kind: 'binary', sizeBytes: 0, message: '未连接到 Coder Workspace' };
    }
    const cfg = getExecCfg();
    return previewAbsoluteFile(cfg.serverUrl, cfg.sessionToken, activeCoderAgentRef.current, absPath);
  }, []);

  const refreshSwarmWorkers = useCallback(async () => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    if (!cfg.serverUrl || !cfg.sessionToken) return;
    try {
      const list = await fetchSwarmWorkers(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        activeSessionRef.current,
      );
      setSwarmWorkers(list);
    } catch {
      // ignore
    }
  }, []);

  const refreshSchedules = useCallback(async () => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    if (!cfg.serverUrl || !cfg.sessionToken) return;
    try {
      const list = await fetchRemoteSchedules(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        activeSessionRef.current,
      );
      setSchedules(list);
    } catch {
      // ignore
    }
  }, []);

  const killTask = useCallback(
    async (pid: number) => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) return;
      const cfg = getExecCfg();
      try {
        await killRemoteProcess(cfg.serverUrl, cfg.sessionToken, activeCoderAgentRef.current, pid);
        triggerHaptic('medium');
        showToast(`已发送终止信号至 PID ${pid}`, 'amber');
        setBackgroundTasks((prev) => prev.filter((t) => t.pid !== pid));
      } catch (err) {
        showToast(`停止任务失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [showToast, triggerHaptic],
  );

  const updateAcpLaunchOptions = useCallback(
    async (next: Partial<AcpLaunchOptions>) => {
      const merged: AcpLaunchOptions = { ...acpLaunchOptionsRef.current, ...next };
      acpLaunchOptionsRef.current = merged;
      setAcpLaunchOptionsState(merged);
      saveStoredJson(LAUNCH_OPTS_STORAGE_KEY, merged);
      triggerHaptic('medium');

      if (connectionModeRef.current === 'ssh' && getActiveSshConfig()) {
        const sshCfg = getActiveSshConfig()!;
        const sshCmd = buildSshAcpCommand(
          activeAgyBinRef.current || 'agy',
          activeCoderCwdRef.current,
          permissionModeRef.current === 'bypass',
          merged,
        );
        clientRef.current.updateConfig({
          mode: 'ssh',
          endpoint: `ssh://${sshCfg.username}@${sshCfg.host}:${sshCfg.port || 22}`,
          sshConfig: sshCfg,
          sshCommand: sshCmd,
        });
        clientRef.current.connect();
        showToast('已应用 ACP 启动参数，正在通过 SSH 重连...', 'emerald');
        return;
      }

      if (connectionModeRef.current === 'coder-pty' && lastCoderWsItemRef.current?.agentId) {
        const cfg = getExecCfg();
        const wsItem = lastCoderWsItemRef.current;
        if (cfg.serverUrl && cfg.sessionToken && wsItem.agentId) {
          const ptyUrl = buildCoderAcpPtyUrl(
            cfg.serverUrl,
            wsItem.agentId,
            activeAgyBinRef.current || 'agy',
            activeCoderCwdRef.current,
            permissionModeRef.current === 'bypass',
            merged,
          );
          setEndpoint(ptyUrl);
          clientRef.current.updateConfig({
            mode: 'coder-pty',
            endpoint: ptyUrl,
            headers: buildCoderPtyHeaders(cfg.serverUrl, cfg.sessionToken),
          });
          clientRef.current.connect();
          showToast('已应用 ACP 启动参数，正在重连...', 'emerald');
          return;
        }
      }
      showToast('已保存 ACP 启动参数', 'emerald');
    },
    [showToast, triggerHaptic],
  );

  const runAgyMaintenance = useCallback(
    async (action: 'update' | 'rc-status' | 'rc-start' | 'rc-stop' | 'logout'): Promise<string> => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) {
        showToast('请先连接 Coder Workspace', 'amber');
        return '未连接 Coder Workspace';
      }
      const cfg = getExecCfg();
      const map: Record<typeof action, string> = {
        update: 'update',
        'rc-status': 'remote-control status',
        'rc-start': 'remote-control start',
        'rc-stop': 'remote-control stop',
        logout: 'logout',
      };
      try {
        const out = await runAgyCliCommand(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          activeAgyBinRef.current || 'agy',
          map[action],
        );
        appendTerminal('sys', `[agy ${map[action]}]\n${out || '(完成)'}`);
        showToast(`已执行 agy ${map[action]}`, 'emerald');
        return out || '执行完成';
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        showToast(`执行失败：${msg}`, 'danger');
        return msg;
      }
    },
    [appendTerminal, showToast],
  );

  const finalizeStreamingTurn = useCallback(() => {
    setStreamEvents((prev) => {
      let changed = false;
      const next: StreamEvent[] = [];
      for (const ev of prev) {
        // Drop empty placeholder cards if cancelled/errored before first token arrived
        if (
          !ev.isUser &&
          ev.isStreaming &&
          !ev.message &&
          !ev.thinking &&
          (!ev.toolCalls || ev.toolCalls.length === 0)
        ) {
          changed = true;
          continue;
        }
        const hasStreamingFlag = Boolean(ev.isStreaming);
        const hasStreamingChip = ev.statusChip?.label === '流式输出中';
        const hasRunningTool = ev.toolCalls?.some((tc) => tc.status === 'running');
        if (!hasStreamingFlag && !hasStreamingChip && !hasRunningTool) {
          next.push(ev);
          continue;
        }
        changed = true;
        next.push({
          ...ev,
          isStreaming: false,
          statusChip: hasStreamingChip ? undefined : ev.statusChip,
          toolCalls: hasRunningTool
            ? ev.toolCalls?.map((tc) => (tc.status === 'running' ? { ...tc, status: 'done' as const } : tc))
            : ev.toolCalls,
        });
      }
      return changed ? next : prev;
    });
  }, []);

  const cancelCurrentPrompt = useCallback(async () => {
    triggerHaptic('medium');
    setIsStreaming(false);
    activeStreamMsgIdRef.current = null;
    finalizeStreamingTurn();
    if (activeSessionRef.current && clientRef.current.isConnected()) {
      await clientRef.current
        .sendRequest('session/cancel', { sessionId: activeSessionRef.current })
        .catch(() => undefined);
    }
    setAgents((prev) => ({
      ...prev,
      [DEFAULT_AGENT_ID]: { ...prev[DEFAULT_AGENT_ID], status: 'paused' },
    }));
    showToast('已中断当前生成', 'amber');
  }, [showToast, triggerHaptic]);

  const forkCurrentConversation = useCallback(async () => {
    if (!activeSessionRef.current || !clientRef.current.isConnected()) {
      showToast('当前无活跃会话可分支', 'amber');
      return;
    }
    const cwd = activeCoderCwdRef.current || '.';
    try {
      const forked = await clientRef.current.sendRequest<{ sessionId: string }>('session/fork', {
        sessionId: activeSessionRef.current,
        cwd,
      });
      activeSessionRef.current = forked.sessionId;
      setActiveSessionId(forked.sessionId);
      const curWsId = activeWorkspaceIdRef.current;
      const newConv: AgyConversationItem = {
        id: forked.sessionId,
        projectId: curWsId || 'current',
        title: `分支 · ${forked.sessionId.slice(0, 8)}`,
        preview: '从当前会话分叉',
        stepCount: 0,
        isActive: true,
        lastModified: new Date().toISOString().slice(0, 16).replace('T', ' '),
        cwd,
      };
      setWorkspaces((prev) =>
        prev.map((w) => {
          if (w.id !== curWsId && w.cwd !== cwd) return w;
          const existing = w.conversations ?? [];
          if (existing.some((c) => c.id === forked.sessionId)) return w;
          return {
            ...w,
            conversations: [newConv, ...existing],
            conversationCount: (w.conversationCount ?? existing.length) + 1,
            latestConversationId: forked.sessionId,
          };
        }),
      );
      if (activeModelIdRef.current) {
        clientRef.current
          .sendRequest('session/set_model', {
            sessionId: forked.sessionId,
            modelId: activeModelIdRef.current,
          })
          .catch(() => undefined);
      }
      triggerHaptic('success');
      showToast(`已在当前项目创建分支会话：${forked.sessionId.slice(0, 8)}`, 'emerald');
    } catch (err) {
      showToast(`Fork 失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
    }
  }, [showToast, triggerHaptic]);

  const deleteConversation = useCallback(
    async (convId: string) => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) return;
      const cfg = getExecCfg();
      try {
        await deleteRemoteConversation(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          activeAgyBinRef.current || 'agy',
          convId,
        );
        setWorkspaces((prev) =>
          prev.map((w) => ({
            ...w,
            conversations: (w.conversations ?? []).filter((c) => c.id !== convId),
            conversationCount:
              w.conversations !== undefined
                ? w.conversations.filter((c) => c.id !== convId).length
                : w.conversationCount,
          })),
        );
        if (activeSessionRef.current === convId) {
          activeSessionRef.current = null;
          setActiveSessionId(null);
          setStreamEvents([]);
        }
        triggerHaptic('medium');
        showToast(`已删除会话 ${convId.slice(0, 8)}`, 'amber');
      } catch (err) {
        showToast(`删除失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [showToast, triggerHaptic],
  );

  const compactConversation = useCallback(
    async (convId: string) => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) return;
      const cfg = getExecCfg();
      try {
        await compactRemoteConversation(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          activeAgyBinRef.current || 'agy',
          convId,
        );
        triggerHaptic('success');
        showToast(`已压缩会话 ${convId.slice(0, 8)} 上下文`, 'emerald');
      } catch (err) {
        showToast(`压缩失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [showToast, triggerHaptic],
  );

  const refreshGitBranches = useCallback(async () => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    const cwd = activeCoderCwdRef.current;
    if (!cfg.serverUrl || !cfg.sessionToken || !cwd) return;
    try {
      const res = await listRemoteGitBranches(cfg.serverUrl, cfg.sessionToken, activeCoderAgentRef.current, cwd);
      setGitBranches(res.branches);
      setCurrentGitBranch(res.current);
    } catch {
      // ignore
    }
  }, []);

  const refreshGitCommits = useCallback(async () => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    const cwd = activeCoderCwdRef.current;
    if (!cfg.serverUrl || !cfg.sessionToken || !cwd) return;
    setIsLoadingCommits(true);
    try {
      const commits = await fetchRemoteGitLog(cfg.serverUrl, cfg.sessionToken, activeCoderAgentRef.current, cwd, 15);
      setGitCommits(commits);
    } catch {
      // ignore
    } finally {
      setIsLoadingCommits(false);
    }
  }, []);

  const loadCommitDiff = useCallback(async (commitHash: string): Promise<DiffFile[]> => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return [];
    const cfg = getExecCfg();
    const cwd = activeCoderCwdRef.current;
    if (!cfg.serverUrl || !cfg.sessionToken || !cwd) return [];
    return fetchRemoteCommitDiff(cfg.serverUrl, cfg.sessionToken, activeCoderAgentRef.current, cwd, commitHash);
  }, []);

  const refreshBackgroundTasks = useCallback(async (overrideConvId?: string) => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    if (!cfg.serverUrl || !cfg.sessionToken) return;
    setIsLoadingTasks(true);
    try {
      const tasks = await fetchBackgroundTasks(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        overrideConvId ?? activeSessionRef.current ?? undefined,
      );
      setBackgroundTasks(tasks);
    } catch {
      // ignore transient errors
    } finally {
      setIsLoadingTasks(false);
    }
  }, []);

  const readTaskLog = useCallback(async (logPath: string): Promise<string> => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) {
      return '当前未连接到 Coder Workspace';
    }
    const cfg = getExecCfg();
    if (!cfg.serverUrl || !cfg.sessionToken) return '缺少 Coder 凭证';
    return readBackgroundTaskLog(cfg.serverUrl, cfg.sessionToken, activeCoderAgentRef.current, logPath);
  }, []);

  const setPermissionMode = useCallback(
    async (mode: PermissionMode) => {
      const prevMode = permissionModeRef.current;
      permissionModeRef.current = mode;
      setPermissionModeState(mode);
      saveStoredJson(PERMISSION_MODE_STORAGE_KEY, mode);
      triggerHaptic('medium');

      const labels: Record<PermissionMode, string> = {
        strict: '严格审批 (Strict)',
        'accept-edits': '自动编辑 (Accept Edits)',
        auto: '全自动放行 (Auto)',
        bypass: '跳过权限 (Bypass Permissions)',
      };

      const acpModeId = mode === 'accept-edits' ? 'accept-edits' : 'default';

      if (clientRef.current.isConnected() && activeSessionRef.current) {
        clientRef.current
          .sendRequest('session/set_mode', {
            sessionId: activeSessionRef.current,
            modeId: acpModeId,
          })
          .catch(() => undefined);
      }

      // Sync remote settings.json toolPermission & restart agy acp when switching strictness/bypass
      const needsStrictSync = mode === 'strict' || mode === 'accept-edits';
      const needsRestart =
        (prevMode === 'bypass') !== (mode === 'bypass') ||
        (needsStrictSync && (prevMode === 'auto' || prevMode === 'bypass' || prevMode === mode));

      if (connectionModeRef.current === 'ssh' && getActiveSshConfig()) {
        const sshCfg = getActiveSshConfig()!;
        if (needsStrictSync) {
          await syncRemoteToolPermissionSetting(
            SSH_VIRTUAL_BASE_URL,
            SSH_VIRTUAL_TOKEN,
            SSH_VIRTUAL_AGENT_ID,
            '',
          ).catch(() => undefined);
        }
        if (needsRestart) {
          const sshCmd = buildSshAcpCommand(
            activeAgyBinRef.current || 'agy',
            activeCoderCwdRef.current,
            mode === 'bypass',
            acpLaunchOptionsRef.current,
          );
          clientRef.current.updateConfig({
            mode: 'ssh',
            endpoint: `ssh://${sshCfg.username}@${sshCfg.host}:${sshCfg.port || 22}`,
            sshConfig: sshCfg,
            sshCommand: sshCmd,
          });
          clientRef.current.connect();
          appendTerminal('sys', `[SSH 权限模式] 已切换为 ${labels[mode]}，正在重启 ACP...`);
          showToast(`已切换为 ${labels[mode]}，正在重连生效`, mode === 'bypass' ? 'amber' : 'emerald');
          return;
        }
      }

      if (connectionModeRef.current === 'coder-pty' && lastCoderWsItemRef.current?.agentId) {
        const cfg = getExecCfg();
        const wsItem = lastCoderWsItemRef.current;
        if (cfg.serverUrl && cfg.sessionToken && wsItem.agentId) {
          if (needsStrictSync) {
            await syncRemoteToolPermissionSetting(cfg.serverUrl, cfg.sessionToken, wsItem.agentId, '').catch(
              () => undefined,
            );
          }
          if (needsRestart) {
            const ptyUrl = buildCoderAcpPtyUrl(
              cfg.serverUrl,
              wsItem.agentId,
              activeAgyBinRef.current || 'agy',
              activeCoderCwdRef.current,
              mode === 'bypass',
              acpLaunchOptionsRef.current,
            );
            setEndpoint(ptyUrl);
            clientRef.current.updateConfig({
              mode: 'coder-pty',
              endpoint: ptyUrl,
              headers: buildCoderPtyHeaders(cfg.serverUrl, cfg.sessionToken),
            });
            clientRef.current.connect();
            appendTerminal(
              'sys',
              `[权限模式] 已切换为 ${labels[mode]}，正在重启 ACP 以使权限策略生效...`,
            );
            showToast(`已切换为 ${labels[mode]}，正在重连生效`, mode === 'bypass' ? 'amber' : 'emerald');
            return;
          }
        }
      }

      appendTerminal('sys', `[权限模式] 已切换为 ${labels[mode]}`);
      showToast(`已切换为 ${labels[mode]}`, mode === 'bypass' ? 'amber' : 'emerald');
    },
    [appendTerminal, showToast, triggerHaptic],
  );

  const refreshWorkspaceData = useCallback(async () => {
    const client = clientRef.current;

    // Mode 1: Coder PTY mode -> query git diff & files directly over Coder PTY
    if (isRemoteShell() && activeCoderAgentRef.current) {
      const cfg = getExecCfg();
      const agentId = activeCoderAgentRef.current;
      const cwd = activeCoderCwdRef.current;
      if (!cfg.serverUrl || !cfg.sessionToken) return;
      try {
        const [diffs, fileNodes, commits] = await Promise.all([
          fetchCoderGitDiff(cfg.serverUrl, cfg.sessionToken, agentId, cwd),
          fetchCoderWorkspaceFiles(cfg.serverUrl, cfg.sessionToken, agentId, cwd),
          cwd ? fetchRemoteGitLog(cfg.serverUrl, cfg.sessionToken, agentId, cwd, 15) : Promise.resolve([]),
        ]);
        setDiffFiles(diffs);
        setFiles(fileNodes);
        setGitCommits(commits);
      } catch {
        // Ignore transient PTY errors
      }
      return;
    }

    // Mode 2: Standard agy-acp-bridge WebSocket mode
    if (!client.isConnected()) return;

    try {
      const wsInfo = await client.sendRequest<{
        id: string;
        name: string;
        cwd: string;
        branch: string;
        dirtyCount: number;
      }>('bridge.workspace.info', {});

      const project: WorkspaceProject = {
        id: wsInfo.id,
        name: wsInfo.name,
        subtitle: wsInfo.cwd,
        cwd: wsInfo.cwd,
        branch: wsInfo.branch,
        activeWorkers: activeSessionRef.current ? 1 : 0,
        status: wsInfo.dirtyCount > 0 ? 'review-needed' : 'active',
        icon: 'code',
        tokensUsed: 0,
        health: 100,
        sessionId: activeSessionRef.current ?? undefined,
      };
      setWorkspaces([project]);
      setActiveWorkspaceId((prev) => prev || project.id);
    } catch {
      // Pure ACP without bridge extension
    }

    try {
      const diffRes = await client.sendRequest<{ files: DiffFile[] }>('bridge.git.diff', {});
      setDiffFiles(diffRes.files ?? []);
    } catch {
      // Ignore
    }

    try {
      const filesRes = await client.sendRequest<{ files: WorkspaceFileNode[] }>('bridge.files.list', {});
      setFiles(filesRes.files ?? []);
    } catch {
      // Ignore
    }
  }, []);

  const checkoutGitBranch = useCallback(
    async (branch: string) => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) return;
      const cfg = getExecCfg();
      const cwd = activeCoderCwdRef.current;
      if (!cfg.serverUrl || !cfg.sessionToken || !cwd) return;
      try {
        await checkoutRemoteGitBranch(cfg.serverUrl, cfg.sessionToken, activeCoderAgentRef.current, cwd, branch);
        setCurrentGitBranch(branch);
        setWorkspaces((prev) =>
          prev.map((w) => (w.cwd === cwd ? { ...w, branch } : w)),
        );
        triggerHaptic('success');
        showToast(`已切换分支：${branch}`, 'emerald');
        refreshWorkspaceData();
      } catch (err) {
        showToast(`切换分支失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [refreshWorkspaceData, showToast, triggerHaptic],
  );

  const discardGitFile = useCallback(
    async (relPath: string) => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) return;
      const cfg = getExecCfg();
      const cwd = activeCoderCwdRef.current;
      if (!cfg.serverUrl || !cfg.sessionToken || !cwd) return;
      try {
        await discardRemoteGitFile(cfg.serverUrl, cfg.sessionToken, activeCoderAgentRef.current, cwd, relPath);
        triggerHaptic('medium');
        showToast(`已撤销改动：${relPath}`, 'amber');
        await refreshWorkspaceData();
      } catch (err) {
        showToast(`撤销失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [refreshWorkspaceData, showToast, triggerHaptic],
  );

  const saveWorkspaceFile = useCallback(
    async (relPath: string, content: string) => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) {
        showToast('未连接 Coder Workspace', 'amber');
        return;
      }
      const cfg = getExecCfg();
      try {
        await saveRemoteWorkspaceFile(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          activeCoderCwdRef.current || '/home/coder',
          relPath,
          content,
        );
        triggerHaptic('success');
        showToast(`已保存：${relPath}`, 'emerald');
        refreshWorkspaceData();
      } catch (err) {
        showToast(`保存失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [refreshWorkspaceData, showToast, triggerHaptic],
  );

  const connectCoderWorkspace = useCallback(
    async (wsItem: CoderWorkspaceItem) => {
      const cfg = coderConfigRef.current;
      if (!cfg.serverUrl || !cfg.sessionToken) {
        showToast('请先配置 Coder 服务器地址与 Token', 'amber');
        setIsCoderSheetOpen(true);
        return;
      }

      if (wsItem.buildStatus !== 'running' || !wsItem.agentId) {
        if (cfg.autoStartStopped) {
          await startCoderWorkspaceAction(wsItem.id);
        } else {
          showToast(`Workspace「${wsItem.name}」未运行，请先启动`, 'amber');
        }
        return;
      }

      triggerHaptic('medium');
      setCoderWorkspaces((prev) =>
        prev.map((w) => (w.id === wsItem.id ? { ...w, scanning: true } : w)),
      );
      showToast(`正在通过 Coder 隧道扫描 ${wsItem.name} 中的 agy...`, 'blue');

      try {
        const probe = await scanWorkspaceForAgy(
          cfg.serverUrl,
          cfg.sessionToken,
          wsItem.agentId,
          wsItem.directory,
        );

        setCoderWorkspaces((prev) => {
          const updated = prev.map((w) =>
            w.id === wsItem.id ? { ...w, scanning: false, probe } : w,
          );
          setWorkspaces(mapCoderWorkspacesToProjects(updated));
          return updated;
        });

        if (!probe.found || !probe.agyBin) {
          triggerHaptic('error');
          showToast(`未在「${wsItem.name}」中检测到 agy，请先安装 agy CLI`, 'danger');
          return;
        }

        // Auto-start agy acp --stdio over Coder PTY WebSocket!
        triggerHaptic('success');
        const ptyUrl = buildCoderAcpPtyUrl(
          cfg.serverUrl,
          wsItem.agentId,
          probe.agyBin,
          probe.cwd,
          permissionModeRef.current === 'bypass',
          acpLaunchOptionsRef.current,
        );
        setActiveWorkspaceId(`coder-${wsItem.id}`);
        setActiveCoderAgentId(wsItem.agentId);
        activeCoderAgentRef.current = wsItem.agentId;
        activeCoderCwdRef.current = probe.cwd || wsItem.directory;
        activeAgyBinRef.current = probe.agyBin;
        lastCoderWsItemRef.current = wsItem;
        hasEverConnectedRef.current = true;
        saveStoredJson(LAST_CONN_STORAGE_KEY, {
          mode: 'coder-pty',
          coderWorkspaceId: wsItem.id,
        } satisfies StoredLastConnection);

        // Auto-upsert this Coder workspace into savedConnections so it's always reusable
        const existingCoderProf = savedConnectionsRef.current.find(
          (p) =>
            p.type === 'coder' &&
            normalizeCoderBaseUrl(p.coderServerUrl || '') === normalizeCoderBaseUrl(cfg.serverUrl) &&
            (p.coderWorkspaceId === wsItem.id || !p.coderWorkspaceId),
        );
        saveConnectionProfile({
          id: existingCoderProf?.id,
          name: existingCoderProf?.name || `Coder · ${wsItem.name}`,
          type: 'coder',
          coderServerUrl: cfg.serverUrl,
          coderSessionToken: cfg.sessionToken,
          coderWorkspaceId: wsItem.id,
          coderWorkspaceName: wsItem.name,
        }).then((saved) => setActiveProfileId(saved.id));
        setConnectionMode('coder-pty');
        connectionModeRef.current = 'coder-pty';
        setEndpoint(ptyUrl);
        setConnectionError(null);
        activeSessionRef.current = null;
        setActiveSessionId(null);

        clientRef.current.updateConfig({
          mode: 'coder-pty',
          endpoint: ptyUrl,
          headers: buildCoderPtyHeaders(cfg.serverUrl, cfg.sessionToken),
        });
        clientRef.current.connect();

        appendTerminal(
          'sys',
          `[Coder] 已在 ${wsItem.name} 检测到 agy ${probe.agyVersion ?? ''} (${probe.agyBin})，正在自动启动 ACP...`,
        );
        showToast(`检测到 agy ${probe.agyVersion ?? ''}，正在扫描工作区项目...`, 'emerald');
        setIsCoderSheetOpen(false);

        // Fetch live model list & remote MCP servers from the workspace
        fetchAgyModelsViaPty(cfg.serverUrl, cfg.sessionToken, wsItem.agentId, probe.agyBin)
          .then((families) => {
            if (families.length > 0) syncModelsList(families);
          })
          .catch(() => undefined);

        refreshRemoteMcpServers();
        refreshQuota();
        refreshPlugins();
        refreshCustomizations();
        refreshSchedules();
        refreshSwarmWorkers();

        // Discover Antigravity's native project categories, conversations & daily token heatmap
        scanAntigravityProjects(
          cfg.serverUrl,
          cfg.sessionToken,
          wsItem.agentId,
          wsItem.id,
          probe.agyVersion,
        )
          .then(({ projects, dailyTokens: tokensMap }) => {
            if (Object.keys(tokensMap).length > 0) {
              setDailyTokens(tokensMap);
            }
            if (projects.length > 0) {
              setWorkspaces(projects);
              setActiveWorkspaceId(projects[0].id);
              activeCoderCwdRef.current = projects[0].cwd;
              if (projects[0].latestConversationId) {
                activeSessionRef.current = projects[0].latestConversationId;
                setActiveSessionId(projects[0].latestConversationId);
                refreshBackgroundTasks(projects[0].latestConversationId);
                refreshArtifacts(projects[0].latestConversationId);
              } else {
                refreshBackgroundTasks();
                refreshArtifacts();
              }
              showToast(`已加载 ${projects.length} 个项目与每日 Token 统计`, 'emerald');
              refreshWorkspaceData();
            }
          })
          .catch(() => undefined);
      } catch (err) {
        setCoderWorkspaces((prev) =>
          prev.map((w) => (w.id === wsItem.id ? { ...w, scanning: false } : w)),
        );
        showToast(`扫描失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [appendTerminal, mapCoderWorkspacesToProjects, showToast, startCoderWorkspaceAction, triggerHaptic],
  );

  const syncModelsList = useCallback((families: ModelFamilyOption[], currentModelId?: string) => {
    if (families.length === 0) return;
    setModelFamilies(families);
    modelFamiliesRef.current = families;

    // Prefer user's persisted/selected modelId first, then server currentModelId
    const targetId = activeModelIdRef.current || currentModelId;
    if (targetId) {
      for (const fam of families) {
        if (fam.standaloneModelId === targetId) {
          setActiveModelFamilyId(fam.id);
          activeModelFamilyIdRef.current = fam.id;
          setActiveModel(fam.label);
          activeModelRef.current = fam.label;
          setActiveModelId(targetId);
          activeModelIdRef.current = targetId;
          return;
        }
        for (const eff of fam.supportedEfforts) {
          if (fam.effortModelIds[eff] === targetId) {
            setActiveModelFamilyId(fam.id);
            activeModelFamilyIdRef.current = fam.id;
            setThinkingEffort(eff);
            thinkingEffortRef.current = eff;
            setActiveModel(fam.label);
            activeModelRef.current = fam.label;
            setActiveModelId(targetId);
            activeModelIdRef.current = targetId;
            return;
          }
        }
      }
    }

    const preferredFamId = activeModelFamilyIdRef.current || families[0].id;
    const preferredEffort = thinkingEffortRef.current || 'high';
    const first = resolveAgyModelSelection(families, preferredFamId, preferredEffort);
    if (first.family) {
      setActiveModelFamilyId(first.family.id);
      activeModelFamilyIdRef.current = first.family.id;
      setThinkingEffort(first.effort);
      thinkingEffortRef.current = first.effort;
      setActiveModel(first.family.label);
      activeModelRef.current = first.family.label;
      setActiveModelId(first.modelId);
      activeModelIdRef.current = first.modelId;
    }
  }, []);

  const refreshAgyModels = useCallback(async () => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    if (!cfg.serverUrl || !cfg.sessionToken) return;
    setIsLoadingModels(true);
    try {
      const families = await fetchAgyModelsViaPty(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        activeAgyBinRef.current,
      );
      if (families.length > 0) {
        syncModelsList(families);
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingModels(false);
    }
  }, [syncModelsList]);

  const ensureSession = useCallback(async (): Promise<string | null> => {
    if (activeSessionRef.current) return activeSessionRef.current;
    const client = clientRef.current;
    if (!client.isConnected()) {
      showToast('请先连接 agy acp 或 Coder Workspace', 'amber');
      return null;
    }

    const cwd = activeCoderCwdRef.current || workspaces[0]?.cwd || '.';
    const mcpServers = mcpTools
      .filter((t) => t.policy !== 'OFF' && t.endpointUrl)
      .map((t) => ({ name: t.name, type: 'http', url: t.endpointUrl }));

    try {
      const res = await client.sendRequest<{
        sessionId: string;
        models?: { availableModels?: { modelId: string; name?: string }[]; currentModelId?: string };
      }>('session/new', {
        cwd,
        mcpServers,
      });
      if (res.models?.availableModels && res.models.availableModels.length > 0) {
        const fams = groupRawModelsToFamilies(
          res.models.availableModels.map((m) => ({ modelId: m.modelId, displayName: m.name || m.modelId })),
        );
        syncModelsList(fams, res.models.currentModelId);
      }
      activeSessionRef.current = res.sessionId;
      setActiveSessionId(res.sessionId);
      setAuthRequired(false);
      if (activeModelIdRef.current && activeModelIdRef.current !== res.models?.currentModelId) {
        client
          .sendRequest('session/set_model', {
            sessionId: res.sessionId,
            modelId: activeModelIdRef.current,
          })
          .catch(() => undefined);
      }
      appendTerminal('sys', `已创建 ACP 会话：${res.sessionId}`);
      return res.sessionId;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('auth')) {
        setAuthRequired(true);
        showToast('需要认证：请在「设置」中完成 ACP 登录认证', 'amber');
        setActiveTab('settings');
      } else {
        showToast(`创建会话失败：${msg}`, 'danger');
      }
      return null;
    }
  }, [appendTerminal, mcpTools, showToast, workspaces]);

  const syncLatestRemoteState = useCallback(async () => {
    refreshWorkspaceData();

    if (!isRemoteShell() || !activeCoderAgentRef.current) return;
    const cfg = getExecCfg();
    const agentId = activeCoderAgentRef.current;
    if (!cfg.serverUrl || !cfg.sessionToken) return;

    const currentSession = activeSessionRef.current;

    // 1. Refresh latest transcript for the currently open conversation (if not mid-stream)
    if (currentSession && !isStreamingRef.current) {
      fetchAntigravityTranscript(cfg.serverUrl, cfg.sessionToken, agentId, currentSession)
        .then((hist) => {
          if (hist.length > 0 && activeSessionRef.current === currentSession && !isStreamingRef.current) {
            setStreamEvents(hist);
          }
        })
        .catch(() => undefined);
    }

    // 2. Refresh projects, conversation list & daily token heatmap without clobbering active selection
    const wsId =
      connectionModeRef.current === 'ssh'
        ? `ssh-${lastSshProfileRef.current?.id || 'host'}`
        : lastCoderWsItemRef.current?.id;
    if (wsId) {
      scanAntigravityProjects(
        cfg.serverUrl,
        cfg.sessionToken,
        agentId,
        wsId,
        lastCoderWsItemRef.current?.probe?.agyVersion,
      )
        .then(({ projects, dailyTokens: tokensMap }) => {
          if (Object.keys(tokensMap).length > 0) {
            setDailyTokens(tokensMap);
          }
          if (projects.length > 0) {
            setWorkspaces(projects);
            const curWsId = activeWorkspaceIdRef.current;
            const stillExists = projects.some((p) => p.id === curWsId);
            if (!stillExists) {
              setActiveWorkspaceId(projects[0].id);
              activeCoderCwdRef.current = projects[0].cwd;
            }
          }
        })
        .catch(() => undefined);
    }

    // 3. Refresh quota, session token usage, running background tasks & artifacts
    refreshQuota();
    if (currentSession) refreshSessionUsage(currentSession);
    refreshBackgroundTasks(currentSession ?? undefined);
    refreshArtifacts(currentSession ?? undefined);
  }, [refreshArtifacts, refreshBackgroundTasks, refreshQuota, refreshSessionUsage, refreshWorkspaceData]);

  const rebuildAndConnect = useCallback(
    (toastText?: string) => {
      setConnectionError(null);
      setIsStreaming(false);
      activeStreamMsgIdRef.current = null;
      finalizeStreamingTurn();

      if (connectionModeRef.current === 'ssh' && getActiveSshConfig()) {
        const sshCfg = getActiveSshConfig()!;
        const sshCmd = buildSshAcpCommand(
          activeAgyBinRef.current || 'agy',
          activeCoderCwdRef.current,
          permissionModeRef.current === 'bypass',
          acpLaunchOptionsRef.current,
        );
        const ep = `ssh://${sshCfg.username}@${sshCfg.host}:${sshCfg.port || 22}`;
        setEndpoint(ep);
        clientRef.current.updateConfig({
          mode: 'ssh',
          endpoint: ep,
          sshConfig: sshCfg,
          sshCommand: sshCmd,
        });
        clientRef.current.connect();
        if (toastText) showToast(toastText, 'blue');
        return;
      }

      if (connectionModeRef.current === 'coder-pty' && lastCoderWsItemRef.current?.agentId) {
        const cfg = getExecCfg();
        const wsItem = lastCoderWsItemRef.current;
        if (cfg.serverUrl && cfg.sessionToken && wsItem.agentId) {
          const ptyUrl = buildCoderAcpPtyUrl(
            cfg.serverUrl,
            wsItem.agentId,
            activeAgyBinRef.current || 'agy',
            activeCoderCwdRef.current,
            permissionModeRef.current === 'bypass',
            acpLaunchOptionsRef.current,
          );
          setEndpoint(ptyUrl);
          clientRef.current.updateConfig({
            mode: 'coder-pty',
            endpoint: ptyUrl,
            headers: buildCoderPtyHeaders(cfg.serverUrl, cfg.sessionToken),
          });
          clientRef.current.connect();
          if (toastText) showToast(toastText, 'blue');
          return;
        }
      }

      clientRef.current.connect();
      if (toastText) showToast(toastText, 'blue');
    },
    [showToast],
  );

  const initializeAcpSession = useCallback(async () => {
    const client = clientRef.current;
    if (!client.isConnected()) return;

    // Retry initialize up to 2 times with timeout to survive slow Coder PTY bash boot
    let initRes: {
      protocolVersion: number;
      agentInfo?: { name: string; version: string };
      authMethods?: { id: string; name: string; description?: string }[];
    } | null = null;
    let lastErr: unknown = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      if (!client.isConnected()) return;
      try {
        initRes = await client.sendRequest<{
          protocolVersion: number;
          agentInfo?: { name: string; version: string };
          authMethods?: { id: string; name: string; description?: string }[];
        }>(
          'initialize',
          {
            protocolVersion: 1,
            clientInfo: { name: 'agy-mobile', version: '1.0.0' },
            clientCapabilities: {
              fs: { readTextFile: true, writeTextFile: true },
              terminal: true,
            },
          },
          7000,
        );
        break;
      } catch (err) {
        lastErr = err;
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 900));
        }
      }
    }

    if (!initRes) {
      const msg = lastErr instanceof Error ? lastErr.message : String(lastErr ?? 'ACP 初始化超时');
      setConnectionError(msg);
      appendTerminal('stderr', `ACP 初始化失败：${msg}`);
      return;
    }

    setServerInfo({
      name: initRes.agentInfo?.name ?? 'Antigravity ACP',
      version: initRes.agentInfo?.version ?? '1.0',
      protocolVersion: initRes.protocolVersion ?? 1,
      authMethods: initRes.authMethods ?? [],
    });

    appendTerminal(
      'sys',
      `已握手 ${initRes.agentInfo?.name ?? 'ACP'} v${initRes.agentInfo?.version ?? '1.0'} (protocol v${initRes.protocolVersion ?? 1})`,
    );

    try {
      const listRes = await client.sendRequest<{
        sessions?: { sessionId: string; cwd?: string; title?: string }[];
      }>('session/list', {}, 6000);
      setAuthRequired(false);
      const sessions = listRes.sessions ?? [];
      // Preserve user's active session; only default to sessions[0] if none selected yet
      if (!activeSessionRef.current && sessions.length > 0) {
        activeSessionRef.current = sessions[0].sessionId;
        setActiveSessionId(sessions[0].sessionId);
      }

      // Explicitly resume the active session on the newly connected agy acp process
      const targetSessionId = activeSessionRef.current;
      if (targetSessionId) {
        suppressReplayRef.current = true;
        try {
          await client
            .sendRequest(
              'session/resume',
              {
                sessionId: targetSessionId,
                cwd: activeCoderCwdRef.current || '.',
              },
              6000,
            )
            .catch(() =>
              client
                .sendRequest(
                  'session/load',
                  {
                    sessionId: targetSessionId,
                    cwd: activeCoderCwdRef.current || '.',
                  },
                  6000,
                )
                .catch(() => undefined),
            );

          // Re-apply active model & permission mode on the resumed session
          if (activeModelIdRef.current) {
            client
              .sendRequest('session/set_model', {
                sessionId: targetSessionId,
                modelId: activeModelIdRef.current,
              })
              .catch(() => undefined);
          }
          if (permissionModeRef.current !== 'strict') {
            client
              .sendRequest('session/set_mode', {
                sessionId: targetSessionId,
                modeId: permissionModeRef.current === 'accept-edits' ? 'accept-edits' : 'default',
              })
              .catch(() => undefined);
          }
        } finally {
          setTimeout(() => {
            suppressReplayRef.current = false;
            activeStreamMsgIdRef.current = null;
          }, 350);
        }
      }
    } catch (listErr) {
      const msg = listErr instanceof Error ? listErr.message : '';
      if (msg.toLowerCase().includes('auth')) {
        setAuthRequired(true);
        appendTerminal('sys', 'ACP 服务端要求认证，请在「设置」页点击认证方式完成登录');
      }
    }

    // Pull latest transcript, projects, diff, files, quota, tasks & artifacts
    await syncLatestRemoteState();
  }, [appendTerminal, syncLatestRemoteState]);

  const handleNotification = useCallback(
    (notif: JsonRpcNotification) => {
      if (notif.method === 'bridge.terminal.output') {
        const stream = (notif.params.stream as TerminalLine['stream']) || 'stdout';
        const text = String(notif.params.text ?? '');
        if (text) appendTerminal(stream, text);
        return;
      }

      if (notif.method !== 'session/update') return;
      if (suppressReplayRef.current) return;
      const update = (notif.params.update ?? notif.params) as Record<string, unknown>;
      const kind = String(update.sessionUpdate ?? update.type ?? '');

      if (kind === 'user_message_chunk') {
        activeStreamMsgIdRef.current = null;
        return;
      }

      if (kind === 'agent_message_chunk' || kind === 'agent_thought_chunk') {
        const content = update.content as { type?: string; text?: string } | undefined;
        const delta = content?.text ?? (typeof update.text === 'string' ? update.text : '');
        if (!delta) return;

        setStreamEvents((prev) => {
          const msgId = activeStreamMsgIdRef.current;
          const idx = msgId ? prev.findIndex((e) => e.id === msgId) : -1;
          if (idx >= 0) {
            const existing = prev[idx];
            const updated: StreamEvent =
              kind === 'agent_thought_chunk'
                ? {
                    ...existing,
                    thinking: `${existing.thinking ?? ''}${delta}`,
                    thoughtSummary: `${existing.thinking ?? ''}${delta}`.slice(-120),
                  }
                : { ...existing, message: `${existing.message}${delta}` };
            const next = [...prev];
            next[idx] = updated;
            return next;
          }
          const newId = `ev-acp-${Date.now()}`;
          activeStreamMsgIdRef.current = newId;
          const liveModel =
            activeModelRef.current && activeModelRef.current !== '未加载模型'
              ? activeModelRef.current
              : activeModelIdRef.current || undefined;
          return [
            ...prev,
            {
              id: newId,
              timestamp: nowTime(),
              agentId: DEFAULT_AGENT_ID,
              agentName: 'Antigravity',
              role: 'Orchestrator',
              thoughtSummary: kind === 'agent_thought_chunk' ? delta : '',
              thinking: kind === 'agent_thought_chunk' ? delta : undefined,
              message: kind === 'agent_message_chunk' ? delta : '',
              model: liveModel,
              isStreaming: true,
            },
          ];
        });
        return;
      }

      if (kind === 'plan') {
        const entries = (update.entries as { content?: string; status?: string }[]) ?? [];
        setAgents((prev) => ({
          ...prev,
          [DEFAULT_AGENT_ID]: {
            ...prev[DEFAULT_AGENT_ID],
            status: 'running',
            progressItems: entries.map((e, i) => ({
              id: `plan-${i}`,
              label: e.content || `步骤 ${i + 1}`,
              done: e.status === 'completed',
            })),
            testSummary: `已完成 ${entries.filter((e) => e.status === 'completed').length}/${entries.length} 项计划`,
          },
        }));
        return;
      }

      if (kind === 'tool_call' || kind === 'tool_call_update') {
        const toolCallId = String(update.toolCallId ?? `tc-${Date.now()}`);
        const toolName = String(update.title ?? update.name ?? toolCallId);
        const status = String(update.status ?? 'in_progress');
        const tcStatus: 'done' | 'running' | 'error' =
          status === 'completed' ? 'done' : status === 'failed' || status === 'error' ? 'error' : 'running';

        appendTerminal('sys', `[工具] ${toolName} (${status})`);
        setStreamEvents((prev) => {
          const msgId = activeStreamMsgIdRef.current;
          const idx = msgId ? prev.findIndex((e) => e.id === msgId) : -1;
          const item = { id: toolCallId, name: String(update.kind ?? 'tool'), summary: toolName, status: tcStatus };
          if (idx >= 0) {
            const existing = prev[idx];
            const list = [...(existing.toolCalls ?? [])];
            const tIdx = list.findIndex((t) => t.id === toolCallId);
            if (tIdx >= 0) list[tIdx] = { ...list[tIdx], ...item };
            else list.push(item);
            const next = [...prev];
            next[idx] = { ...existing, toolCalls: list };
            return next;
          }
          const newId = `ev-acp-${Date.now()}`;
          activeStreamMsgIdRef.current = newId;
          const liveModel =
            activeModelRef.current && activeModelRef.current !== '未加载模型'
              ? activeModelRef.current
              : activeModelIdRef.current || undefined;
          return [
            ...prev,
            {
              id: newId,
              timestamp: nowTime(),
              agentId: DEFAULT_AGENT_ID,
              agentName: 'Antigravity',
              role: 'Orchestrator',
              thoughtSummary: '',
              message: '',
              model: liveModel,
              toolCalls: [item],
              isStreaming: true,
            },
          ];
        });
        setAgents((prev) => ({
          ...prev,
          [DEFAULT_AGENT_ID]: {
            ...prev[DEFAULT_AGENT_ID],
            status: status === 'completed' ? 'passed' : 'running',
            logs: [...prev[DEFAULT_AGENT_ID].logs.slice(-40), `[${nowFullTime()}] ${toolName}: ${status}`],
          },
        }));
        setTrajectory((prev) => {
          const id = String(update.toolCallId ?? `tc-${Date.now()}`);
          const idx = prev.findIndex((n) => n.id === id);
          const node: TrajectoryNode = {
            id,
            stage: status === 'completed' ? 'Verification' : 'Tool Calls',
            title: toolName,
            agent: 'Code Worker',
            status: status === 'completed' ? 'done' : 'active',
            durationSec: 1,
            tokens: 0,
            steps: 1,
            detail: `工具状态：${status}`,
          };
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = node;
            return next;
          }
          return [...prev, node];
        });

        if (status === 'completed') {
          refreshWorkspaceData();
        }
      }
    },
    [appendTerminal, refreshWorkspaceData],
  );

  const handleServerRequest = useCallback(
    (req: JsonRpcRequest) => {
      if (req.method === 'session/request_permission') {
        const params = (req.params ?? {}) as Record<string, unknown>;
        const toolCall = (params.toolCall ?? {}) as Record<string, unknown>;
        const rawOptions = (params.options as AcpPermissionOption[]) ?? [];
        const toolName = String(toolCall.title ?? toolCall.kind ?? 'tool_execution');
        const rawInput = (toolCall.rawInput ?? params) as Record<string, unknown>;
        const command = String(
          rawInput.command ?? rawInput.CommandLine ?? rawInput.path ?? toolName,
        );

        // Auto-approve when permissionMode is 'auto' or 'bypass'
        if (permissionModeRef.current === 'auto' || permissionModeRef.current === 'bypass') {
          const allowOpt =
            rawOptions.find((o) => o.kind?.includes('allow') || o.optionId.includes('allow')) ??
            rawOptions[0];
          clientRef.current.sendResponse(req.id, {
            outcome: allowOpt
              ? { outcome: 'selected', optionId: allowOpt.optionId }
              : { outcome: 'cancelled' },
          });
          appendTerminal('sys', `[${permissionModeRef.current.toUpperCase()}] 已自动放行权限：${toolName}`);
          showToast(`已自动放行：${toolName}`, 'emerald');
          return;
        }

        const approval: ApprovalRequest = {
          id: `apr-${req.id}-${Date.now()}`,
          rpcId: req.id,
          sessionId: typeof params.sessionId === 'string' ? params.sessionId : undefined,
          toolName,
          riskLevel: 'high',
          command,
          agentName: 'Antigravity ACP',
          rationale: String(toolCall.title ?? '服务端请求高危工具执行授权'),
          params: rawInput,
          options: rawOptions,
          createdAt: nowFullTime(),
          status: 'pending',
        };

        setApprovals((prev) => [approval, ...prev]);
        triggerHaptic('medium');
        showToast(`收到权限审批请求：${toolName}`, 'amber');
        return;
      }

      clientRef.current.sendResponse(req.id, undefined, {
        code: -32601,
        message: `Client method not implemented: ${req.method}`,
      });
    },
    [showToast, triggerHaptic],
  );

  const handleNotificationRef = useRef(handleNotification);
  handleNotificationRef.current = handleNotification;
  const handleServerRequestRef = useRef(handleServerRequest);
  handleServerRequestRef.current = handleServerRequest;
  const rebuildAndConnectRef = useRef(rebuildAndConnect);
  rebuildAndConnectRef.current = rebuildAndConnect;
  const syncLatestRemoteStateRef = useRef(syncLatestRemoteState);
  syncLatestRemoteStateRef.current = syncLatestRemoteState;

  useEffect(() => {
    const client = clientRef.current;
    const offStatus = client.onStatus((status, latency, errMsg) => {
      setConnectionStatus(status);
      connectionStatusRef.current = status;
      setLatencyMs(latency);
      if (errMsg) setConnectionError(errMsg);
      if (status === 'connected') {
        setConnectionError(null);
        hasEverConnectedRef.current = true;
        reconnectAttemptRef.current = 0;
        if (autoReconnectTimerRef.current) {
          clearTimeout(autoReconnectTimerRef.current);
          autoReconnectTimerRef.current = null;
        }
      } else if (status === 'disconnected' && hasEverConnectedRef.current) {
        setIsStreaming(false);
        activeStreamMsgIdRef.current = null;
        finalizeStreamingTurn();
        // Automatic background reconnect with exponential backoff (2s, 4s, 8s, max 12s)
        if (autoReconnectTimerRef.current) clearTimeout(autoReconnectTimerRef.current);
        const delayMs = Math.min(12000, 2000 * Math.pow(2, Math.min(reconnectAttemptRef.current, 3)));
        reconnectAttemptRef.current += 1;
        autoReconnectTimerRef.current = setTimeout(() => {
          if (connectionStatusRef.current === 'disconnected') {
            rebuildAndConnectRef.current();
          }
        }, delayMs);
      }
    });
    const offLog = client.onLog((entry) => {
      setProtocolLogs((prev) => [entry, ...prev].slice(0, 60));
    });
    const offNotif = client.onNotification((n) => handleNotificationRef.current(n));
    const offReq = client.onServerRequest((r) => handleServerRequestRef.current(r));

    return () => {
      if (autoReconnectTimerRef.current) clearTimeout(autoReconnectTimerRef.current);
      offStatus();
      offLog();
      offNotif();
      offReq();
      client.disconnect();
    };
  }, []);

  // Smart foreground resume: probe socket liveness (detect Android half-open TCP!) + sync latest state
  const appStateRef = useRef(AppState.currentState);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      const returnedToForeground = (prev === 'background' || prev === 'inactive') && nextState === 'active';
      if (!returnedToForeground || !hasEverConnectedRef.current) return;

      (async () => {
        if (!clientRef.current.isConnected()) {
          rebuildAndConnectRef.current('检测到切回前台，正在自动重连 ACP...');
          return;
        }
        // Socket claims OPEN, verify it isn't a dead/frozen Android background socket
        const alive = await clientRef.current.checkAlive(4500);
        if (!alive) {
          rebuildAndConnectRef.current('连接已休眠，正在重建 ACP 并同步最新状态...');
        } else {
          // Connection is genuinely alive -> still refresh latest transcript, projects, quota & tasks!
          syncLatestRemoteStateRef.current();
        }
      })();
    });
    return () => sub.remove();
  }, []);

  // Restore last connection & auto-reconnect on App cold start
  const didAutoBootstrapRef = useRef(false);
  useEffect(() => {
    if (didAutoBootstrapRef.current) return;
    didAutoBootstrapRef.current = true;
    (async () => {
      const [
        storedCoder,
        lastConn,
        storedPermMode,
        storedShowThinking,
        storedLaunchOpts,
        storedModelPref,
        storedFontScale,
        storedProfiles,
      ] = await Promise.all([
        loadStoredCoderConfig(),
        loadStoredJson<StoredLastConnection>(LAST_CONN_STORAGE_KEY),
        loadStoredJson<PermissionMode>(PERMISSION_MODE_STORAGE_KEY),
        loadStoredJson<boolean>(SHOW_THINKING_STORAGE_KEY),
        loadStoredJson<AcpLaunchOptions>(LAUNCH_OPTS_STORAGE_KEY),
        loadStoredJson<StoredModelPreference>(MODEL_PREF_STORAGE_KEY),
        loadStoredJson<ChatFontScale>(CHAT_FONT_SCALE_STORAGE_KEY),
        loadStoredJson<SavedConnectionProfile[]>(SAVED_CONNECTIONS_STORAGE_KEY),
      ]);
      if (storedProfiles && Array.isArray(storedProfiles) && storedProfiles.length > 0) {
        savedConnectionsRef.current = storedProfiles;
        setSavedConnections(storedProfiles);
      } else {
        // Migrate existing single config into savedConnections on first launch
        const migrated: SavedConnectionProfile[] = [];
        const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
        if (storedCoder?.serverUrl && storedCoder.sessionToken) {
          migrated.push({
            id: 'conn-migrated-coder',
            name: '默认 Coder 连接',
            type: 'coder',
            coderServerUrl: storedCoder.serverUrl,
            coderSessionToken: storedCoder.sessionToken,
            coderWorkspaceId: lastConn?.coderWorkspaceId,
            updatedAt: now,
          });
        }
        if (lastConn && lastConn.mode !== 'coder-pty' && lastConn.endpoint) {
          migrated.push({
            id: 'conn-migrated-direct',
            name: `${lastConn.mode.toUpperCase()} 桥接`,
            type: 'direct',
            mode: lastConn.mode,
            endpoint: lastConn.endpoint,
            token: lastConn.token,
            updatedAt: now,
          });
        }
        if (migrated.length > 0) {
          persistConnections(migrated);
        }
      }
      if (storedFontScale && ['compact', 'normal', 'large'].includes(storedFontScale)) {
        setChatFontScaleState(storedFontScale);
      }
      if (storedPermMode && ['strict', 'accept-edits', 'auto', 'bypass'].includes(storedPermMode)) {
        permissionModeRef.current = storedPermMode;
        setPermissionModeState(storedPermMode);
      }
      if (typeof storedShowThinking === 'boolean') {
        setShowThinkingState(storedShowThinking);
      }
      if (storedLaunchOpts) {
        acpLaunchOptionsRef.current = storedLaunchOpts;
        setAcpLaunchOptionsState(storedLaunchOpts);
      }
      if (storedModelPref?.modelId) {
        activeModelFamilyIdRef.current = storedModelPref.familyId || '';
        setActiveModelFamilyId(storedModelPref.familyId || '');
        if (storedModelPref.effort) {
          thinkingEffortRef.current = storedModelPref.effort;
          setThinkingEffort(storedModelPref.effort);
        }
        activeModelIdRef.current = storedModelPref.modelId;
        setActiveModelId(storedModelPref.modelId);
        if (storedModelPref.label) {
          activeModelRef.current = storedModelPref.label;
          setActiveModel(storedModelPref.label);
        }
      }
      if (storedCoder) {
        setCoderConfig(storedCoder);
        coderConfigRef.current = storedCoder;
      }

      if (lastConn?.mode === 'ssh' && lastConn.profileId) {
        const sshProf = savedConnectionsRef.current.find(
          (p) => p.id === lastConn.profileId && p.type === 'ssh',
        );
        if (sshProf) {
          connectSshProfileRef.current(sshProf);
          return;
        }
      } else if (lastConn?.mode === 'coder-pty' && storedCoder?.enabled && storedCoder.serverUrl && storedCoder.sessionToken) {
        try {
          const list = await listCoderWorkspaces(storedCoder.serverUrl, storedCoder.sessionToken);
          setCoderWorkspaces(list);
          const target =
            list.find((w) => w.id === lastConn.coderWorkspaceId) ??
            list.find((w) => w.buildStatus === 'running');
          if (target && target.buildStatus === 'running') {
            connectCoderWorkspace(target);
            return;
          }
          setWorkspaces(mapCoderWorkspacesToProjects(list));
        } catch {
          // ignore cold-start offline error
        }
      } else if (lastConn && lastConn.mode !== 'coder-pty' && lastConn.endpoint) {
        setConnectionMode(lastConn.mode);
        connectionModeRef.current = lastConn.mode;
        setEndpoint(lastConn.endpoint);
        hasEverConnectedRef.current = true;
        clientRef.current.updateConfig({
          mode: lastConn.mode,
          endpoint: lastConn.endpoint,
          token: lastConn.token,
        });
        clientRef.current.connect();
      } else if (storedCoder?.enabled && storedCoder.serverUrl && storedCoder.sessionToken) {
        refreshCoderWorkspaces(storedCoder);
      }
    })();
  }, [connectCoderWorkspace, mapCoderWorkspacesToProjects, refreshCoderWorkspaces]);

  const prevStatusRef = useRef<ConnectionStatus>('disconnected');
  useEffect(() => {
    if (prevStatusRef.current !== 'connected' && connectionStatus === 'connected') {
      const delay = connectionModeRef.current === 'coder-pty' ? 500 : 0;
      const t = setTimeout(() => {
        initializeAcpSession();
      }, delay);
      prevStatusRef.current = connectionStatus;
      return () => clearTimeout(t);
    }
    prevStatusRef.current = connectionStatus;
  }, [connectionStatus, initializeAcpSession]);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [workspaces, activeWorkspaceId],
  );

  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === 'pending'),
    [approvals],
  );

  const activeSwarmCount = activeSessionId ? 1 : 0;

  const selectWorkspace = useCallback(
    (id: string) => {
      setActiveWorkspaceId(id);
      triggerHaptic('light');
      const ws = workspaces.find((w) => w.id === id);
      if (!ws) return;

      // If this is a discovered Antigravity project inside the currently connected Coder workspace
      if (
        (ws.id.startsWith('agyproj-') || ws.id.startsWith('proj-')) &&
        ws.coderAgentId &&
        ws.coderAgentId === activeCoderAgentRef.current
      ) {
        activeCoderCwdRef.current = ws.cwd;
        activeSessionRef.current = ws.latestConversationId ?? null;
        setActiveSessionId(ws.latestConversationId ?? null);
        showToast(
          `已切换 Antigravity 项目 → ${ws.name}${ws.conversationCount ? ` (${ws.conversationCount} 个对话)` : ''}`,
          'blue',
        );
        refreshWorkspaceData();
        refreshBackgroundTasks(ws.latestConversationId);
        return;
      }

      if (ws.coderWorkspaceId) {
        const coderItem = coderWorkspaces.find((c) => c.id === ws.coderWorkspaceId);
        if (coderItem) {
          connectCoderWorkspace(coderItem);
          return;
        }
      }
      if (ws.sessionId) {
        activeSessionRef.current = ws.sessionId;
        setActiveSessionId(ws.sessionId);
      }
      showToast(`已切换工作区 → ${ws.name}`, 'blue');
    },
    [coderWorkspaces, connectCoderWorkspace, refreshWorkspaceData, workspaces, triggerHaptic, showToast],
  );

  const selectConversation = useCallback(
    async (conv: AgyConversationItem) => {
      triggerHaptic('light');
      activeSessionRef.current = conv.id;
      activeStreamMsgIdRef.current = null;
      setActiveSessionId(conv.id);
      setStreamEvents([]);
      if (conv.cwd) {
        activeCoderCwdRef.current = conv.cwd;
      }
      setActiveTab('stream');
      showToast(`正在加载对话：${conv.title.slice(0, 22)}`, 'blue');

      // Resume session on ACP server while suppressing duplicate replay chunks
      if (clientRef.current.isConnected()) {
        suppressReplayRef.current = true;
        clientRef.current
          .sendRequest('session/resume', {
            sessionId: conv.id,
            cwd: conv.cwd || activeCoderCwdRef.current || '.',
          })
          .catch(() =>
            clientRef.current
              .sendRequest('session/load', {
                sessionId: conv.id,
                cwd: conv.cwd || activeCoderCwdRef.current || '.',
              })
              .catch(() => undefined),
          )
          .finally(() => {
            if (activeModelIdRef.current) {
              clientRef.current
                .sendRequest('session/set_model', {
                  sessionId: conv.id,
                  modelId: activeModelIdRef.current,
                })
                .catch(() => undefined);
            }
            setTimeout(() => {
              suppressReplayRef.current = false;
              activeStreamMsgIdRef.current = null;
            }, 350);
          });
      }

      // Load clean structured Antigravity transcript (USER_INPUT + thinking + toolCalls + Markdown)
      if (isRemoteShell() && activeCoderAgentRef.current) {
        const cfg = getExecCfg();
        try {
          const hist = await fetchAntigravityTranscript(
            cfg.serverUrl,
            cfg.sessionToken,
            activeCoderAgentRef.current,
            conv.id,
          );
          if (hist.length > 0) {
            setStreamEvents(hist);
          } else {
            setStreamEvents([
              {
                id: `conv-banner-${conv.id}`,
                timestamp: conv.lastModified.slice(11, 16) || nowTime(),
                agentId: DEFAULT_AGENT_ID,
                agentName: 'Antigravity',
                role: 'Orchestrator',
                thoughtSummary: `已切换至历史对话（${conv.stepCount} 步）`,
                message: conv.preview || conv.title,
                statusChip: { label: conv.isActive ? '运行中' : '历史对话', tone: conv.isActive ? 'emerald' : 'blue' },
                secondaryChip: conv.id.slice(0, 8),
              },
            ]);
          }
        } catch {
          // ignore
        }
      }
      refreshWorkspaceData();
      refreshBackgroundTasks(conv.id);
      refreshArtifacts(conv.id);
      refreshSessionUsage(conv.id);
    },
    [refreshArtifacts, refreshBackgroundTasks, refreshSessionUsage, refreshWorkspaceData, showToast, triggerHaptic],
  );

  const createNewProject = useCallback(
    async (rawName: string) => {
      const name = rawName.trim();
      if (!name) return;
      if (!isRemoteShell() || !activeCoderAgentRef.current) {
        showToast('请先通过 Coder 插件连接 Workspace', 'amber');
        setIsCoderSheetOpen(true);
        return;
      }
      const cfg = getExecCfg();
      try {
        const created = await createCoderProjectDir(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          name,
        );
        const newProj: WorkspaceProject = {
          id: `agyproj-new-${Date.now()}`,
          name: created.name,
          subtitle: created.cwd.replace(/^\/home\/[^/]+/, '~'),
          cwd: created.cwd,
          branch: created.branch,
          activeWorkers: 0,
          status: 'active',
          icon: 'code',
          tokensUsed: 0,
          health: 100,
          coderAgentId: activeCoderAgentRef.current,
          coderBuildStatus: 'running',
          conversationCount: 0,
          conversations: [],
        };
        setWorkspaces((prev) => [newProj, ...prev]);
        setActiveWorkspaceId(newProj.id);
        activeCoderCwdRef.current = newProj.cwd;
        activeSessionRef.current = null;
        setActiveSessionId(null);
        triggerHaptic('success');
        showToast(`已创建并选中项目：${created.name}`, 'emerald');
        refreshWorkspaceData();
      } catch (err) {
        showToast(`创建项目失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [refreshWorkspaceData, showToast, triggerHaptic],
  );

  const startNewConversation = useCallback(() => {
    triggerHaptic('light');
    activeSessionRef.current = null;
    activeStreamMsgIdRef.current = null;
    setActiveSessionId(null);
    setStreamEvents([]);
    setSessionUsage(null);
    setActiveTab('stream');
    showToast(`已新建空白会话（${activeWorkspace?.name ?? '当前项目'}）`, 'blue');
  }, [activeWorkspace?.name, showToast, triggerHaptic]);

  const openFolderPicker = useCallback(() => {
    if (!isRemoteShell() || !activeCoderAgentRef.current) {
      showToast('请先在设置中连接 Coder Workspace', 'amber');
      setIsCoderSheetOpen(true);
      return;
    }
    triggerHaptic('light');
    setIsFolderPickerOpen(true);
  }, [showToast, triggerHaptic]);

  const closeFolderPicker = useCallback(() => setIsFolderPickerOpen(false), []);

  const browseRemoteDirectories = useCallback(async (dirPath?: string) => {
    const cfg = getExecCfg();
    if (!activeCoderAgentRef.current || !cfg.serverUrl || !cfg.sessionToken) {
      return { currentPath: '/home/coder', parentPath: null, dirs: [] };
    }
    return listRemoteDirectories(cfg.serverUrl, cfg.sessionToken, activeCoderAgentRef.current, dirPath);
  }, []);

  const createRemoteFolder = useCallback(async (parentDir: string, folderName: string) => {
    const cfg = getExecCfg();
    if (!activeCoderAgentRef.current || !cfg.serverUrl || !cfg.sessionToken) {
      throw new Error('未连接 Coder Workspace');
    }
    const createdPath = await createRemoteDirectory(
      cfg.serverUrl,
      cfg.sessionToken,
      activeCoderAgentRef.current,
      parentDir,
      folderName,
    );
    triggerHaptic('success');
    showToast(`已新建文件夹：${folderName}`, 'emerald');
    return createdPath;
  }, [showToast, triggerHaptic]);

  const selectFolderAsProject = useCallback(
    async (dirPath: string) => {
      const cfg = getExecCfg();
      if (!activeCoderAgentRef.current || !cfg.serverUrl || !cfg.sessionToken) return;
      try {
        const info = await inspectRemoteProjectDir(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          dirPath,
        );
        const newProj: WorkspaceProject = {
          id: `agyproj-dir-${Date.now()}`,
          name: info.name,
          subtitle: info.cwd.replace(/^\/home\/[^/]+/, '~'),
          cwd: info.cwd,
          branch: info.branch,
          activeWorkers: 0,
          status: 'active',
          icon: 'code',
          tokensUsed: 0,
          health: 100,
          coderAgentId: activeCoderAgentRef.current,
          coderBuildStatus: 'running',
          conversationCount: 0,
          conversations: [],
        };
        setWorkspaces((prev) => {
          const exists = prev.find((p) => p.cwd === info.cwd);
          if (exists) {
            setActiveWorkspaceId(exists.id);
            return prev;
          }
          setActiveWorkspaceId(newProj.id);
          return [newProj, ...prev];
        });
        activeCoderCwdRef.current = info.cwd;
        activeSessionRef.current = null;
        setActiveSessionId(null);
        setIsFolderPickerOpen(false);
        triggerHaptic('success');
        showToast(`已选择项目目录：${info.name}`, 'emerald');
        refreshWorkspaceData();
      } catch (err) {
        showToast(`打开文件夹失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [refreshWorkspaceData, showToast, triggerHaptic],
  );

  const openAgentSheet = useCallback(
    (agentId: string) => {
      triggerHaptic('light');
      setSelectedAgentId(agentId);
    },
    [triggerHaptic],
  );

  const closeAgentSheet = useCallback(() => setSelectedAgentId(null), []);

  const openSwarmSheet = useCallback(
    (presetGoal = '') => {
      triggerHaptic('light');
      setSwarmPresetGoal(presetGoal);
      setIsSwarmSheetOpen(true);
    },
    [triggerHaptic],
  );

  const closeSwarmSheet = useCallback(() => setIsSwarmSheetOpen(false), []);

  const openCoderSheet = useCallback(() => {
    triggerHaptic('light');
    setIsCoderSheetOpen(true);
  }, [triggerHaptic]);

  const closeCoderSheet = useCallback(() => setIsCoderSheetOpen(false), []);

  const openModelSheet = useCallback(() => {
    triggerHaptic('light');
    setIsModelSheetOpen(true);
  }, [triggerHaptic]);

  const closeModelSheet = useCallback(() => setIsModelSheetOpen(false), []);

  const applyModelAndEffort = useCallback(
    async (familyId: string, effort: ThinkingEffort) => {
      const resolved = resolveAgyModelSelection(modelFamiliesRef.current, familyId, effort);
      if (!resolved.family) return;
      setActiveModelFamilyId(resolved.family.id);
      activeModelFamilyIdRef.current = resolved.family.id;
      setThinkingEffort(resolved.effort);
      thinkingEffortRef.current = resolved.effort;
      setActiveModel(resolved.family.label);
      activeModelRef.current = resolved.family.label;
      setActiveModelId(resolved.modelId);
      activeModelIdRef.current = resolved.modelId;
      saveStoredJson(MODEL_PREF_STORAGE_KEY, {
        familyId: resolved.family.id,
        effort: resolved.effort,
        modelId: resolved.modelId,
        label: resolved.family.label,
      } satisfies StoredModelPreference);
      triggerHaptic('medium');

      if (clientRef.current.isConnected() && activeSessionRef.current) {
        try {
          await clientRef.current.sendRequest('session/set_model', {
            sessionId: activeSessionRef.current,
            modelId: resolved.modelId,
          });
          showToast(`已切换模型：${resolved.displayLabel}`, 'emerald');
        } catch {
          // Fallback: also try set_config_option
          await clientRef.current
            .sendRequest('session/set_config_option', {
              sessionId: activeSessionRef.current,
              configId: 'model',
              value: resolved.modelId,
            })
            .catch(() => undefined);
          showToast(`已设为 ${resolved.displayLabel}（下轮对话生效）`, 'blue');
        }
      } else {
        showToast(`已设为 ${resolved.displayLabel}`, 'blue');
      }
    },
    [showToast, triggerHaptic],
  );

  const sendCommand = useCallback(
    async (rawText: string, overrideAttachments?: PromptAttachment[]) => {
      const text = rawText.trim();
      const attachments = overrideAttachments ?? draftAttachmentsRef.current;
      if (!text && attachments.length === 0) return;
      triggerHaptic('light');

      if (text === '/swarm') {
        openSwarmSheet('');
        return;
      }
      if (text === '/diff') {
        await refreshWorkspaceData();
        setAuxiliaryView('review');
        return;
      }

      if (!clientRef.current.isConnected()) {
        showToast('未连接到 agy acp，请先在「设置」或 Coder 插件中连接', 'amber');
        setActiveTab('settings');
        return;
      }

      const sessionId = await ensureSession();
      if (!sessionId) return;

      lastPromptRef.current = text;
      activeStreamMsgIdRef.current = null;
      if (attachments.length > 0) {
        setDraftAttachments([]);
      }

      const promptBlocks: Record<string, unknown>[] = [];
      if (text) {
        promptBlocks.push({ type: 'text', text });
      }
      for (const att of attachments) {
        if (att.kind === 'image' && att.base64) {
          promptBlocks.push({
            type: 'image',
            data: att.base64,
            mimeType: att.mimeType || 'image/jpeg',
          });
        } else if (att.kind === 'audio' && att.base64) {
          promptBlocks.push({
            type: 'audio',
            data: att.base64,
            mimeType: att.mimeType || 'audio/m4a',
          });
        } else if (att.base64) {
          promptBlocks.push({
            type: 'resource',
            resource: {
              uri: `file:///${att.name}`,
              mimeType: att.mimeType || 'application/octet-stream',
              blob: att.base64,
            },
          });
        } else {
          promptBlocks.push({
            type: 'text',
            text: `[附件: ${att.name}]`,
          });
        }
      }

      const pendingAgentId = `ev-acp-${Date.now() + 1}`;
      activeStreamMsgIdRef.current = pendingAgentId;
      const liveModel =
        activeModelRef.current && activeModelRef.current !== '未加载模型'
          ? activeModelRef.current
          : activeModelIdRef.current || undefined;

      setStreamEvents((prev) => [
        ...prev,
        {
          id: `ev-u-${Date.now()}`,
          timestamp: nowTime(),
          agentId: DEFAULT_AGENT_ID,
          agentName: '我',
          role: 'Orchestrator',
          thoughtSummary: '已通过 ACP 发送指令',
          message: text || (attachments.length > 0 ? `发送了 ${attachments.length} 个附件` : ''),
          attachments: attachments.length > 0 ? attachments : undefined,
          isUser: true,
        },
        {
          id: pendingAgentId,
          timestamp: nowTime(),
          agentId: DEFAULT_AGENT_ID,
          agentName: 'Antigravity',
          role: 'Orchestrator',
          thoughtSummary: '',
          message: '',
          model: liveModel,
          isStreaming: true,
        },
      ]);
      setTrajectory((prev) => [
        ...prev,
        {
          id: `goal-${Date.now()}`,
          stage: 'Goal Input',
          title: (text || `[${attachments.length} 个附件]`).slice(0, 48),
          agent: 'Orchestrator',
          status: 'done',
          durationSec: 0,
          tokens: 0,
          steps: 1,
          detail: text || attachments.map((a) => a.name).join(', '),
        },
      ]);
      setAgents((prev) => ({
        ...prev,
        [DEFAULT_AGENT_ID]: { ...prev[DEFAULT_AGENT_ID], status: 'running' },
      }));
      setActiveTab('stream');

      setIsStreaming(true);
      try {
        await clientRef.current.sendRequest('session/prompt', {
          sessionId,
          prompt: promptBlocks,
        });
        activeStreamMsgIdRef.current = null;
        setAgents((prev) => ({
          ...prev,
          [DEFAULT_AGENT_ID]: { ...prev[DEFAULT_AGENT_ID], status: 'passed' },
        }));
        await refreshWorkspaceData();
        refreshArtifacts();
        refreshQuota();
        refreshSessionUsage(sessionId);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        showToast(`执行失败：${msg}`, 'danger');
        setAgents((prev) => ({
          ...prev,
          [DEFAULT_AGENT_ID]: { ...prev[DEFAULT_AGENT_ID], status: 'idle' },
        }));
      } finally {
        setIsStreaming(false);
        activeStreamMsgIdRef.current = null;
        finalizeStreamingTurn();
      }
    },
    [ensureSession, finalizeStreamingTurn, openSwarmSheet, refreshArtifacts, refreshWorkspaceData, showToast, triggerHaptic],
  );

  const launchTemplate = useCallback(
    (template: SwarmTemplate) => {
      triggerHaptic('medium');
      sendCommand(template.command);
    },
    [sendCommand, triggerHaptic],
  );

  const launchCustomSwarm = useCallback(
    (config: SwarmConfig) => {
      triggerHaptic('success');
      setIsSwarmSheetOpen(false);
      const roleStr = config.roles.join(', ');
      const prompt = `/swarm 角色=[${roleStr}] 最大轮次=${config.maxIterations} 安全模式=${config.securityLevel} 目标：${config.goal}`;
      sendCommand(prompt);
    },
    [sendCommand, triggerHaptic],
  );

  const triggerAgentAction = useCallback(
    async (agentId: string, action: 'rerun' | 'pause' | 'view-log') => {
      triggerHaptic('medium');
      if (action === 'view-log') {
        setSelectedAgentId(null);
        setAuxiliaryView('terminal');
        return;
      }

      if (action === 'pause') {
        if (activeSessionRef.current && clientRef.current.isConnected()) {
          await clientRef.current
            .sendRequest('session/cancel', { sessionId: activeSessionRef.current })
            .catch(() => undefined);
          showToast('已发送 ACP 中断指令（session/cancel）', 'amber');
        } else {
          showToast('当前无活跃 ACP 会话', 'amber');
        }
        return;
      }

      if (action === 'rerun') {
        if (lastPromptRef.current) {
          setSelectedAgentId(null);
          sendCommand(lastPromptRef.current);
        } else {
          showToast('暂无可重跑的历史指令', 'amber');
        }
      }
    },
    [sendCommand, showToast, triggerHaptic],
  );

  const resolveApproval = useCallback(
    async (id: string, decision: 'approved' | 'denied' | 'forked') => {
      const target = approvals.find((a) => a.id === id);
      if (!target) return;

      triggerHaptic(decision === 'denied' ? 'error' : 'success');
      setApprovals((prev) => prev.map((a) => (a.id === id ? { ...a, status: decision } : a)));

      if (decision === 'forked') {
        if (activeSessionRef.current && clientRef.current.isConnected()) {
          try {
            const forked = await clientRef.current.sendRequest<{ sessionId: string }>('session/fork', {
              sessionId: activeSessionRef.current,
              cwd: activeCoderCwdRef.current || '.',
            });
            activeSessionRef.current = forked.sessionId;
            setActiveSessionId(forked.sessionId);
            showToast(`已创建分支会话：${forked.sessionId.slice(0, 12)}`, 'blue');
          } catch (err) {
            showToast(`分支回溯失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
          }
        }
        return;
      }

      if (target.rpcId !== undefined && clientRef.current.isConnected()) {
        const opts = target.options ?? [];
        const chosen =
          decision === 'approved'
            ? opts.find((o) => o.kind?.includes('allow') || o.optionId.includes('allow')) ?? opts[0]
            : opts.find((o) => o.kind?.includes('reject') || o.optionId.includes('reject')) ?? opts[opts.length - 1];

        clientRef.current.sendResponse(target.rpcId, {
          outcome: chosen
            ? { outcome: 'selected', optionId: chosen.optionId }
            : { outcome: 'cancelled' },
        });
      }

      showToast(
        decision === 'approved' ? `已放行：${target.toolName}` : `已拒绝：${target.toolName}`,
        decision === 'approved' ? 'emerald' : 'danger',
      );
    },
    [approvals, showToast, triggerHaptic],
  );

  const cycleMcpToolPolicy = useCallback(
    (toolId: string) => {
      triggerHaptic('light');
      const order: McpPolicy[] = ['ON', 'Force-Ask', 'OFF'];
      setMcpTools((prev) =>
        prev.map((t) => {
          if (t.id !== toolId) return t;
          return { ...t, policy: order[(order.indexOf(t.policy) + 1) % order.length] };
        }),
      );
    },
    [triggerHaptic],
  );

  const toggleMcpTool = useCallback(
    async (toolId: string) => {
      triggerHaptic('light');
      const target = mcpTools.find((t) => t.id === toolId);
      if (!target) return;
      const nextEnable = target.policy === 'OFF';
      const nextPolicy: McpPolicy = nextEnable ? 'ON' : 'OFF';

      setMcpTools((prev) =>
        prev.map((t) => (t.id === toolId ? { ...t, policy: nextPolicy } : t)),
      );

      if (isRemoteShell() && activeCoderAgentRef.current) {
        const cfg = getExecCfg();
        if (cfg.serverUrl && cfg.sessionToken) {
          try {
            await toggleRemoteMcpServer(
              cfg.serverUrl,
              cfg.sessionToken,
              activeCoderAgentRef.current,
              activeAgyBinRef.current || 'agy',
              target.name,
              nextEnable,
            );
            showToast(
              `已${nextEnable ? '启用' : '停用'}远端 MCP：${target.name}`,
              nextEnable ? 'emerald' : 'amber',
            );
          } catch (err) {
            showToast(
              `切换 MCP 失败：${err instanceof Error ? err.message : String(err)}`,
              'danger',
            );
          }
        }
      }
    },
    [mcpTools, showToast, triggerHaptic],
  );

  const setGlobalSecurityMode = useCallback(
    (mode: GlobalSecurityMode) => {
      triggerHaptic('medium');
      setGlobalSecurityModeState(mode);
      setMcpTools((prev) =>
        prev.map((t) => {
          if (mode === 'Strict Security') {
            return {
              ...t,
              policy: t.id === 'mcp-git' ? 'ON' : t.id === 'mcp-shell' || t.id === 'mcp-fs' ? 'Force-Ask' : 'OFF',
            };
          }
          if (mode === 'Dev Mode') {
            return { ...t, policy: t.id === 'mcp-pg' ? 'Force-Ask' : 'ON' };
          }
          return { ...t, policy: 'ON' };
        }),
      );
    },
    [triggerHaptic],
  );

  const applyMcpSettings = useCallback(() => {
    triggerHaptic('success');
    showToast(
      `已保存「${SECURITY_MODE_LABELS[globalSecurityMode] ?? globalSecurityMode}」策略，将在下次会话生效`,
      'emerald',
    );
  }, [globalSecurityMode, showToast, triggerHaptic]);

  const runTerminalCommand = useCallback(
    async (cmd: string) => {
      const trimmed = cmd.trim();
      if (!trimmed) return;
      triggerHaptic('light');
      appendTerminal('cmd', `$ ${trimmed}`);

      if (isRemoteShell() && activeCoderAgentRef.current) {
        const cfg = getExecCfg();
        const cwd = activeCoderCwdRef.current;
        const cdCmd = cwd ? `cd '${cwd.replace(/'/g, "'\\''")}' 2>/dev/null; ` : '';
        try {
          const out = await runCoderPtyCommand(
            cfg.serverUrl,
            cfg.sessionToken,
            activeCoderAgentRef.current,
            `${cdCmd}${trimmed}`,
            20000,
          );
          if (out) {
            out.split('\n').forEach((line) => appendTerminal('stdout', line));
          } else {
            appendTerminal('sys', '（命令已执行，无输出）');
          }
          await refreshWorkspaceData();
        } catch (err) {
          appendTerminal('stderr', err instanceof Error ? err.message : String(err));
        }
        return;
      }

      if (!clientRef.current.isConnected()) {
        appendTerminal('stderr', '未连接到 agy-acp-bridge 或 Coder Workspace');
        return;
      }
      try {
        await clientRef.current.sendRequest('bridge.terminal.exec', { command: trimmed });
        await refreshWorkspaceData();
      } catch (err) {
        appendTerminal('stderr', err instanceof Error ? err.message : String(err));
      }
    },
    [appendTerminal, refreshWorkspaceData, triggerHaptic],
  );

  const readWorkspaceFile = useCallback(async (relPath: string): Promise<string> => {
    if (isRemoteShell() && activeCoderAgentRef.current) {
      const cfg = getExecCfg();
      return readRemoteFileContent(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        activeCoderCwdRef.current || '/home/coder',
        relPath,
      );
    }
    return '当前仅支持在 Coder PTY 模式下预览远端文件内容';
  }, []);

  const browseWorkspaceDirectory = useCallback(async (relSubDir = ''): Promise<WorkspaceFileNode[]> => {
    if (isRemoteShell() && activeCoderAgentRef.current) {
      const cfg = getExecCfg();
      return listWorkspaceDirectory(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        activeCoderCwdRef.current || '/home/coder',
        relSubDir,
      );
    }
    return [];
  }, []);

  const previewWorkspaceFile = useCallback(async (relPath: string): Promise<FilePreviewResult> => {
    if (isRemoteShell() && activeCoderAgentRef.current) {
      const cfg = getExecCfg();
      return previewRemoteWorkspaceFile(
        cfg.serverUrl,
        cfg.sessionToken,
        activeCoderAgentRef.current,
        activeCoderCwdRef.current || '/home/coder',
        relPath,
      );
    }
    return {
      kind: 'binary',
      sizeBytes: 0,
      message: '当前仅支持在 Coder PTY / SSH 模式下预览远端文件',
    };
  }, []);

  const downloadWorkspaceFile = useCallback(
    async (relPath: string, onProgress?: (percent: number) => void): Promise<boolean> => {
      if (!isRemoteShell() || !activeCoderAgentRef.current) {
        showToast('请先连接工作区后再下载文件', 'amber');
        return false;
      }
      const cfg = getExecCfg();
      const cwd = activeCoderCwdRef.current || '/home/coder';
      const cleanRel = relPath.replace(/^\/+/, '');
      const fallbackName = cleanRel.split('/').pop() || 'download';

      try {
        onProgress?.(0);

        // 1) SSH mode: direct native JSch SFTP streaming (64 KB buffer, unlimited size)
        if (connectionModeRef.current === 'ssh') {
          const sshCfg = getActiveSshConfig();
          if (!sshCfg) throw new Error('SSH 连接配置缺失');
          const stat = await statRemoteFile(
            cfg.serverUrl,
            cfg.sessionToken,
            activeCoderAgentRef.current,
            cwd,
            cleanRel,
          );
          const savedPath = await downloadSftpFileToDownloads(
            sshCfg,
            stat.absPath,
            stat.fileName || fallbackName,
            stat.mimeType || 'application/octet-stream',
            (pct) => {
              if (pct >= 0) onProgress?.(pct);
            },
          );
          triggerHaptic('success');
          showToast(`已保存到手机：${savedPath}`, 'emerald');
          return true;
        }

        // 2) Coder PTY mode: unlimited chunked streaming (512 KB chunks → native MediaStore OutputStream)
        const stat = await statRemoteFile(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          cwd,
          cleanRel,
        );
        const downloadId = `coder-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await beginNativeLocalDownload(
          downloadId,
          stat.fileName || fallbackName,
          stat.mimeType || 'application/octet-stream',
        );

        try {
          const CHUNK_SIZE = 512 * 1024; // 512 KB per chunk
          let offset = 0;
          while (true) {
            const { base64, eof } = await readRemoteFileChunkBase64(
              cfg.serverUrl,
              cfg.sessionToken,
              activeCoderAgentRef.current,
              stat.absPath,
              offset,
              CHUNK_SIZE,
            );
            if (base64.length > 0) {
              const written = await appendNativeLocalDownloadBase64(downloadId, base64);
              offset += written;
              if (stat.sizeBytes > 0) {
                onProgress?.(Math.min(99, Math.round((offset * 100) / stat.sizeBytes)));
              }
            }
            if (eof) break;
          }
          const savedPath = await finishNativeLocalDownload(downloadId);
          onProgress?.(100);
          triggerHaptic('success');
          showToast(`已保存到手机：${savedPath}`, 'emerald');
          return true;
        } catch (chunkErr) {
          abortNativeLocalDownload(downloadId);
          throw chunkErr;
        }
      } catch (err) {
        triggerHaptic('error');
        showToast(err instanceof Error ? `下载失败：${err.message}` : '下载文件失败', 'danger');
        return false;
      }
    },
    [showToast, triggerHaptic],
  );

  const createWorkspaceFile = useCallback(
    async (fileName: string) => {
      const clean = fileName.trim().replace(/^\/+/, '');
      if (!clean || clean.includes('..')) return;

      if (isRemoteShell() && activeCoderAgentRef.current) {
        const cfg = getExecCfg();
        const cwd = activeCoderCwdRef.current;
        const cdCmd = cwd ? `cd '${cwd.replace(/'/g, "'\\''")}' 2>/dev/null; ` : '';
        try {
          await runCoderPtyCommand(
            cfg.serverUrl,
            cfg.sessionToken,
            activeCoderAgentRef.current,
            `${cdCmd}mkdir -p "$(dirname '${clean}')" && touch '${clean}'`,
          );
          triggerHaptic('success');
          showToast(`已在 Coder Workspace 创建：${clean}`, 'emerald');
          await refreshWorkspaceData();
        } catch (err) {
          showToast(`创建失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
        }
        return;
      }

      if (!clientRef.current.isConnected()) {
        showToast('未连接到桥接服务', 'amber');
        return;
      }
      try {
        await clientRef.current.sendRequest('bridge.files.create', { fileName: clean });
        triggerHaptic('success');
        showToast(`已创建文件：${clean}`, 'emerald');
        await refreshWorkspaceData();
      } catch (err) {
        showToast(`创建失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [refreshWorkspaceData, showToast, triggerHaptic],
  );

  const commitWorkspaceDiff = useCallback(async (customMessage?: string) => {
    const commitMsg = (customMessage?.trim() || 'chore: commit via Antigravity ACP Mobile').replace(/"/g, '\\"');
    if (isRemoteShell() && activeCoderAgentRef.current) {
      const cfg = getExecCfg();
      const cwd = activeCoderCwdRef.current;
      const cdCmd = cwd ? `cd '${cwd.replace(/'/g, "'\\''")}' 2>/dev/null; ` : '';
      try {
        await runCoderPtyCommand(
          cfg.serverUrl,
          cfg.sessionToken,
          activeCoderAgentRef.current,
          `${cdCmd}git add -A && git commit -m "${commitMsg}"`,
        );
        triggerHaptic('success');
        showToast('已在 Coder Workspace 提交全部变更', 'emerald');
        await refreshWorkspaceData();
      } catch (err) {
        showToast(`提交失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
      return;
    }

    if (!clientRef.current.isConnected()) {
      showToast('未连接到桥接服务', 'amber');
      return;
    }
    try {
      await clientRef.current.sendRequest('bridge.git.commit', {
        message: commitMsg,
      });
      triggerHaptic('success');
      showToast('已提交工作区全部变更', 'emerald');
      await refreshWorkspaceData();
    } catch (err) {
      showToast(`提交失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
    }
  }, [refreshWorkspaceData, showToast, triggerHaptic]);

  const authenticateAcp = useCallback(
    async (methodId: string) => {
      if (!clientRef.current.isConnected()) {
        showToast('请先连接 WebSocket 服务', 'amber');
        return;
      }
      try {
        await clientRef.current.sendRequest('authenticate', { methodId });
        setAuthRequired(false);
        triggerHaptic('success');
        showToast(`ACP 认证成功（${methodId}）`, 'emerald');
        await initializeAcpSession();
      } catch (err) {
        showToast(`认证失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [initializeAcpSession, showToast, triggerHaptic],
  );

  const updateConnection = useCallback(
    (mode: ConnectionMode, nextEndpoint: string, token?: string) => {
      setConnectionMode(mode);
      connectionModeRef.current = mode;
      setEndpoint(nextEndpoint);
      setConnectionError(null);
      setActiveCoderAgentId(null);
      activeCoderAgentRef.current = null;
      lastCoderWsItemRef.current = null;
      activeSessionRef.current = null;
      setActiveSessionId(null);
      hasEverConnectedRef.current = true;
      saveStoredJson(LAST_CONN_STORAGE_KEY, {
        mode,
        endpoint: nextEndpoint,
        token,
      } satisfies StoredLastConnection);

      // Auto-upsert this direct endpoint into savedConnections
      const existingDirect = savedConnectionsRef.current.find(
        (p) => p.type === 'direct' && p.endpoint === nextEndpoint && p.mode === mode,
      );
      saveConnectionProfile({
        id: existingDirect?.id,
        name: existingDirect?.name || `${mode.toUpperCase()} · ${nextEndpoint.replace(/^wss?:\/\//, '').slice(0, 22)}`,
        type: 'direct',
        mode,
        endpoint: nextEndpoint,
        token,
      }).then((saved) => setActiveProfileId(saved.id));

      clientRef.current.updateConfig({ mode, endpoint: nextEndpoint, token, headers: undefined });
      clientRef.current.connect();
      showToast(`正在连接 ${nextEndpoint}`, 'blue');
    },
    [saveConnectionProfile, showToast],
  );

  const connectSshProfile = useCallback(
    async (profile: SavedConnectionProfile) => {
      if (!profile.sshHost?.trim() || !profile.sshUsername?.trim()) {
        showToast('请填写完整的 SSH 主机与用户名', 'amber');
        return;
      }
      const sshCfg: SshConnectionConfig = {
        host: profile.sshHost.trim(),
        port: profile.sshPort || 22,
        username: profile.sshUsername.trim(),
        authType: profile.sshAuthType || (profile.sshPrivateKey ? 'key' : 'password'),
        password: profile.sshPassword,
        privateKey: profile.sshPrivateKey,
        passphrase: profile.sshPassphrase,
      };
      triggerHaptic('medium');
      setActiveSshConfig(sshCfg);
      lastSshProfileRef.current = profile;
      setActiveProfileId(profile.id);
      showToast(`正在通过 SSH 连接 ${sshCfg.username}@${sshCfg.host} 并扫描 agy...`, 'blue');

      try {
        const probe = await scanWorkspaceForAgy(
          SSH_VIRTUAL_BASE_URL,
          SSH_VIRTUAL_TOKEN,
          SSH_VIRTUAL_AGENT_ID,
        );
        if (!probe.found || !probe.agyBin) {
          triggerHaptic('error');
          showToast(`未在 ${sshCfg.host} 检测到 agy，请先安装 agy CLI`, 'danger');
          return;
        }

        triggerHaptic('success');
        const sshCmd = buildSshAcpCommand(
          probe.agyBin,
          probe.cwd,
          permissionModeRef.current === 'bypass',
          acpLaunchOptionsRef.current,
        );
        const ep = `ssh://${sshCfg.username}@${sshCfg.host}:${sshCfg.port}`;
        setActiveCoderAgentId(SSH_VIRTUAL_AGENT_ID);
        activeCoderAgentRef.current = SSH_VIRTUAL_AGENT_ID;
        activeCoderCwdRef.current = probe.cwd;
        activeAgyBinRef.current = probe.agyBin;
        lastCoderWsItemRef.current = null;
        hasEverConnectedRef.current = true;
        saveStoredJson(LAST_CONN_STORAGE_KEY, {
          mode: 'ssh',
          profileId: profile.id,
        } satisfies StoredLastConnection);
        setConnectionMode('ssh');
        connectionModeRef.current = 'ssh';
        setEndpoint(ep);
        setConnectionError(null);
        activeSessionRef.current = null;
        setActiveSessionId(null);

        clientRef.current.updateConfig({
          mode: 'ssh',
          endpoint: ep,
          sshConfig: sshCfg,
          sshCommand: sshCmd,
        });
        clientRef.current.connect();

        appendTerminal(
          'sys',
          `[SSH] 已在 ${sshCfg.host} 检测到 agy ${probe.agyVersion ?? ''} (${probe.agyBin})，正在自动启动 ACP...`,
        );
        showToast(`SSH 检测到 agy ${probe.agyVersion ?? ''}，正在加载项目...`, 'emerald');

        fetchAgyModelsViaPty(
          SSH_VIRTUAL_BASE_URL,
          SSH_VIRTUAL_TOKEN,
          SSH_VIRTUAL_AGENT_ID,
          probe.agyBin,
        )
          .then((families) => {
            if (families.length > 0) syncModelsList(families);
          })
          .catch(() => undefined);

        refreshRemoteMcpServers();
        refreshQuota();
        refreshPlugins();
        refreshCustomizations();
        refreshSchedules();
        refreshSwarmWorkers();

        scanAntigravityProjects(
          SSH_VIRTUAL_BASE_URL,
          SSH_VIRTUAL_TOKEN,
          SSH_VIRTUAL_AGENT_ID,
          `ssh-${profile.id}`,
          probe.agyVersion,
        )
          .then(({ projects, dailyTokens: tokensMap }) => {
            if (Object.keys(tokensMap).length > 0) {
              setDailyTokens(tokensMap);
            }
            if (projects.length > 0) {
              setWorkspaces(projects);
              setActiveWorkspaceId(projects[0].id);
              activeCoderCwdRef.current = projects[0].cwd;
              if (projects[0].latestConversationId) {
                activeSessionRef.current = projects[0].latestConversationId;
                setActiveSessionId(projects[0].latestConversationId);
                refreshBackgroundTasks(projects[0].latestConversationId);
                refreshArtifacts(projects[0].latestConversationId);
                refreshSessionUsage(projects[0].latestConversationId);
              } else {
                refreshBackgroundTasks();
                refreshArtifacts();
              }
              showToast(`已加载 ${projects.length} 个项目与每日 Token 统计`, 'emerald');
              refreshWorkspaceData();
            } else {
              const fallbackProj: WorkspaceProject = {
                id: `agyproj-ssh-${profile.id}`,
                name: profile.name || sshCfg.host,
                subtitle: (probe.cwd || '~').replace(/^\/home\/[^/]+/, '~'),
                cwd: probe.cwd || '/home/' + sshCfg.username,
                branch: probe.branch || 'main',
                activeWorkers: 1,
                status: 'active',
                icon: 'code',
                tokensUsed: 0,
                health: 100,
                coderAgentId: SSH_VIRTUAL_AGENT_ID,
                coderBuildStatus: 'running',
                agyVersion: probe.agyVersion,
                conversationCount: 0,
                conversations: [],
              };
              setWorkspaces([fallbackProj]);
              setActiveWorkspaceId(fallbackProj.id);
              refreshWorkspaceData();
            }
          })
          .catch(() => undefined);
      } catch (err) {
        triggerHaptic('error');
        showToast(`SSH 连接失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
      }
    },
    [
      appendTerminal,
      refreshArtifacts,
      refreshBackgroundTasks,
      refreshCustomizations,
      refreshPlugins,
      refreshQuota,
      refreshRemoteMcpServers,
      refreshSchedules,
      refreshSessionUsage,
      refreshSwarmWorkers,
      refreshWorkspaceData,
      showToast,
      syncModelsList,
      triggerHaptic,
    ],
  );
  connectSshProfileRef.current = connectSshProfile;

  const connectSavedProfile = useCallback(
    async (id: string) => {
      const profile = savedConnectionsRef.current.find((p) => p.id === id);
      if (!profile) return;
      triggerHaptic('medium');
      setActiveProfileId(profile.id);

      if (profile.type === 'ssh') {
        await connectSshProfile(profile);
        return;
      }

      if (profile.type === 'direct' && profile.endpoint) {
        updateConnection(profile.mode || 'websocket', profile.endpoint, profile.token);
        return;
      }

      if (profile.type === 'coder' && profile.coderServerUrl && profile.coderSessionToken) {
        const nextCfg: CoderPluginConfig = {
          enabled: true,
          serverUrl: normalizeCoderBaseUrl(profile.coderServerUrl),
          sessionToken: profile.coderSessionToken,
          autoStartStopped: coderConfigRef.current.autoStartStopped,
        };
        setCoderConfig(nextCfg);
        coderConfigRef.current = nextCfg;
        await saveStoredCoderConfig(nextCfg);
        showToast(`正在切换至「${profile.name}」...`, 'blue');
        const list = await refreshCoderWorkspaces(nextCfg);
        const target =
          (profile.coderWorkspaceId && list.find((w) => w.id === profile.coderWorkspaceId)) ||
          list.find((w) => w.buildStatus === 'running') ||
          list[0];
        if (target) {
          await connectCoderWorkspace(target);
        } else {
          setIsCoderSheetOpen(true);
        }
      }
    },
    [connectCoderWorkspace, refreshCoderWorkspaces, showToast, triggerHaptic, updateConnection],
  );

  const reconnect = useCallback(() => {
    triggerHaptic('light');
    rebuildAndConnect('正在重新连接 agy acp 并同步最新状态...');
  }, [rebuildAndConnect, triggerHaptic]);

  const value: AcpContextValue = {
    activeTab,
    setActiveTab,
    auxiliaryView,
    setAuxiliaryView,
    selectedAgentId,
    openAgentSheet,
    closeAgentSheet,
    isSwarmSheetOpen,
    openSwarmSheet,
    closeSwarmSheet,
    swarmPresetGoal,
    isCoderSheetOpen,
    openCoderSheet,
    closeCoderSheet,
    isModelSheetOpen,
    openModelSheet,
    closeModelSheet,
    isFolderPickerOpen,
    openFolderPicker,
    closeFolderPicker,
    isConversationSheetOpen,
    openConversationSheet,
    closeConversationSheet,
    draftInput,
    setDraftInput,
    draftAttachments,
    addAttachments,
    removeAttachment,
    clearAttachments,
    inspectApproval,
    setInspectApproval,
    toast,
    showToast,
    coderConfig,
    coderWorkspaces,
    isCoderLoading,
    activeCoderAgentId,
    saveCoderConfig,
    loginCoderAccount,
    refreshCoderWorkspaces,
    startCoderWorkspaceAction,
    connectCoderWorkspace,
    connectionMode,
    endpoint,
    activeModel,
    activeModelFamilyId,
    activeModelId,
    thinkingEffort,
    modelFamilies,
    isLoadingModels,
    refreshAgyModels,
    connectionStatus,
    connectionError,
    latencyMs,
    serverInfo,
    authRequired,
    activeSessionId,
    hapticsEnabled,
    showThinking,
    setShowThinking,
    chatFontScale,
    setChatFontScale,
    clearLocalPreferences,
    quotaGroups,
    isLoadingQuota,
    refreshQuota,
    sessionUsage,
    refreshSessionUsage,
    setActiveModel,
    applyModelAndEffort,
    setHapticsEnabled,
    updateConnection,
    savedConnections,
    activeProfileId,
    saveConnectionProfile,
    deleteConnectionProfile,
    connectSavedProfile,
    reconnect,
    authenticateAcp,
    refreshWorkspaceData,
    protocolLogs,
    workspaces,
    activeWorkspaceId,
    activeWorkspace,
    dailyTokens,
    selectWorkspace,
    selectConversation,
    createNewProject,
    selectFolderAsProject,
    browseRemoteDirectories,
    createRemoteFolder,
    startNewConversation,
    activeSwarmCount,
    agents,
    streamEvents,
    diffFiles,
    approvals,
    pendingApprovals,
    mcpTools,
    isLoadingMcp,
    refreshRemoteMcpServers,
    addMcpServer,
    removeMcpServer,
    plugins,
    isLoadingPlugins,
    refreshPlugins,
    togglePlugin,
    installPlugin,
    uninstallPlugin,
    customizations,
    refreshCustomizations,
    artifacts,
    isLoadingArtifacts,
    refreshArtifacts,
    previewArtifact,
    swarmWorkers,
    refreshSwarmWorkers,
    schedules,
    refreshSchedules,
    killTask,
    acpLaunchOptions,
    updateAcpLaunchOptions,
    runAgyMaintenance,
    isStreaming,
    cancelCurrentPrompt,
    forkCurrentConversation,
    deleteConversation,
    compactConversation,
    gitBranches,
    currentGitBranch,
    gitCommits,
    isLoadingCommits,
    refreshGitCommits,
    loadCommitDiff,
    refreshGitBranches,
    checkoutGitBranch,
    discardGitFile,
    saveWorkspaceFile,
    permissionMode,
    setPermissionMode,
    backgroundTasks,
    isLoadingTasks,
    refreshBackgroundTasks,
    readTaskLog,
    globalSecurityMode,
    terminalLines,
    trajectory,
    files,
    launchTemplate,
    launchCustomSwarm,
    sendCommand,
    triggerAgentAction,
    resolveApproval,
    cycleMcpToolPolicy,
    toggleMcpTool,
    setGlobalSecurityMode,
    applyMcpSettings,
    runTerminalCommand,
    readWorkspaceFile,
    downloadWorkspaceFile,
    browseWorkspaceDirectory,
    previewWorkspaceFile,
    createWorkspaceFile,
    commitWorkspaceDiff,
    triggerHaptic,
  };

  return <AcpContext.Provider value={value}>{children}</AcpContext.Provider>;
};

export function useAcp(): AcpContextValue {
  const ctx = useContext(AcpContext);
  if (!ctx) throw new Error('useAcp must be used within AcpProvider');
  return ctx;
}
