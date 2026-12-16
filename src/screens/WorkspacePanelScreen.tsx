import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  FileCode2,
  FilePlus2,
  FileText,
  FileWarning,
  Folder,
  GitBranch,
  GitCommitHorizontal,
  Image as ImageIcon,
  Network,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Square,
  Terminal,
  Users,
} from 'lucide-react-native';
import { MarkdownMessage } from '../components/MarkdownMessage';
import { SmartDiffView } from '../components/SmartDiffView';
import { SwipeApprovalCard } from '../components/SwipeApprovalCard';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';
import {
  ArtifactItem,
  AuxiliaryView,
  BackgroundTaskItem,
  DiffFile,
  FilePreviewResult,
  GitCommitItem,
  WorkspaceFileNode,
} from '../types/acp';

type PanelSubTab = Exclude<AuxiliaryView, 'none'>;

export const WorkspacePanelScreen: React.FC = () => {
  const {
    auxiliaryView,
    setAuxiliaryView,
    diffFiles,
    pendingApprovals,
    resolveApproval,
    refreshWorkspaceData,
    setInspectApproval,
    terminalLines,
    runTerminalCommand,
    files,
    activeWorkspace,
    browseWorkspaceDirectory,
    previewWorkspaceFile,
    downloadWorkspaceFile,
    saveWorkspaceFile,
    createWorkspaceFile,
    commitWorkspaceDiff,
    gitBranches,
    currentGitBranch,
    gitCommits,
    isLoadingCommits,
    refreshGitCommits,
    loadCommitDiff,
    refreshGitBranches,
    checkoutGitBranch,
    discardGitFile,
    backgroundTasks,
    isLoadingTasks,
    refreshBackgroundTasks,
    readTaskLog,
    killTask,
    schedules,
    refreshSchedules,
    artifacts,
    isLoadingArtifacts,
    refreshArtifacts,
    previewArtifact,
    swarmWorkers,
    refreshSwarmWorkers,
    openSwarmSheet,
  } = useAcp();

  const activeSubTab: PanelSubTab = auxiliaryView === 'none' ? 'review' : auxiliaryView;
  const runningTasks = backgroundTasks.filter((t) => t.status === 'running');

  const [diffExpanded, setDiffExpanded] = useState(false);
  const [showCommitBox, setShowCommitBox] = useState(false);
  const [commitMsg, setCommitMsg] = useState('');
  const [showBranches, setShowBranches] = useState(false);
  const [reviewSubMode, setReviewSubMode] = useState<'auto' | 'working' | 'history'>('auto');
  const [selectedCommit, setSelectedCommit] = useState<GitCommitItem | null>(null);
  const [commitDiffFiles, setCommitDiffFiles] = useState<DiffFile[]>([]);
  const [loadingCommitDiff, setLoadingCommitDiff] = useState(false);

  const effectiveReviewMode: 'working' | 'history' =
    reviewSubMode === 'auto' ? (diffFiles.length > 0 ? 'working' : 'history') : reviewSubMode;

  const handleSelectCommit = async (commit: GitCommitItem) => {
    setSelectedCommit(commit);
    setCommitDiffFiles([]);
    setLoadingCommitDiff(true);
    try {
      const filesForCommit = await loadCommitDiff(commit.hash);
      setCommitDiffFiles(filesForCommit);
    } finally {
      setLoadingCommitDiff(false);
    }
  };

  const [cmdInput, setCmdInput] = useState('');
  const [newFileName, setNewFileName] = useState('');
  const [showCreateFile, setShowCreateFile] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const termScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  // Recursive file browser + smart preview + inline edit
  const [currentDir, setCurrentDir] = useState('');
  const [dirEntries, setDirEntries] = useState<WorkspaceFileNode[]>([]);
  const [loadingDir, setLoadingDir] = useState(false);
  const [openedFilePath, setOpenedFilePath] = useState<string | null>(null);
  const [filePreview, setFilePreview] = useState<FilePreviewResult | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [isEditingFile, setIsEditingFile] = useState(false);
  const [editDraft, setEditDraft] = useState('');
  const [savingFile, setSavingFile] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState(false);
  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);

  const handleDownloadFile = async () => {
    if (!openedFilePath || downloadingFile) return;
    setDownloadingFile(true);
    setDownloadPercent(0);
    try {
      await downloadWorkspaceFile(openedFilePath, (pct) => setDownloadPercent(pct));
    } finally {
      setDownloadingFile(false);
      setDownloadPercent(null);
    }
  };

  // Background task log viewer
  const [selectedTask, setSelectedTask] = useState<BackgroundTaskItem | null>(null);
  const [taskLogContent, setTaskLogContent] = useState('');
  const [loadingTaskLog, setLoadingTaskLog] = useState(false);

  // Artifact viewer
  const [selectedArtifact, setSelectedArtifact] = useState<ArtifactItem | null>(null);
  const [artifactPreview, setArtifactPreview] = useState<FilePreviewResult | null>(null);
  const [loadingArtifact, setLoadingArtifact] = useState(false);

  const loadDirectory = useCallback(
    async (relDir: string) => {
      setLoadingDir(true);
      try {
        const list = await browseWorkspaceDirectory(relDir);
        setDirEntries(list);
      } catch {
        setDirEntries([]);
      } finally {
        setLoadingDir(false);
      }
    },
    [browseWorkspaceDirectory],
  );

  useEffect(() => {
    setCurrentDir('');
    setOpenedFilePath(null);
    setFilePreview(null);
    setIsEditingFile(false);
    setSelectedCommit(null);
    setCommitDiffFiles([]);
    setReviewSubMode('auto');
  }, [activeWorkspace?.id]);

  useEffect(() => {
    if (activeSubTab === 'files' && activeWorkspace) {
      loadDirectory(currentDir);
    }
  }, [activeSubTab, activeWorkspace?.id, currentDir, loadDirectory]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height ?? 0);
      setTimeout(() => termScrollRef.current?.scrollToEnd({ animated: true }), 80);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (activeSubTab === 'terminal' && terminalLines.length > 0) {
      setTimeout(() => termScrollRef.current?.scrollToEnd({ animated: true }), 60);
    }
  }, [activeSubTab, terminalLines.length]);

  const handleOpenTaskLog = async (task: BackgroundTaskItem) => {
    setSelectedTask(task);
    setTaskLogContent('');
    if (!task.logPath) {
      setTaskLogContent(`PID: ${task.pid ?? '-'}\n启动时间: ${task.updatedAt || '未知'}\n命令:\n${task.preview}`);
      return;
    }
    setLoadingTaskLog(true);
    try {
      const text = await readTaskLog(task.logPath);
      setTaskLogContent(text || '（暂无日志输出）');
    } catch (err) {
      setTaskLogContent(`读取日志失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoadingTaskLog(false);
    }
  };

  const handleOpenFile = async (relPath: string) => {
    setOpenedFilePath(relPath);
    setFilePreview(null);
    setIsEditingFile(false);
    setLoadingFile(true);
    try {
      const result = await previewWorkspaceFile(relPath);
      setFilePreview(result);
      if (result.kind === 'text') setEditDraft(result.content ?? '');
    } catch (err) {
      setFilePreview({
        kind: 'binary',
        sizeBytes: 0,
        message: `读取失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setLoadingFile(false);
    }
  };

  const handleSaveFile = async () => {
    if (!openedFilePath) return;
    setSavingFile(true);
    try {
      await saveWorkspaceFile(openedFilePath, editDraft);
      setFilePreview((prev) => (prev ? { ...prev, content: editDraft } : prev));
      setIsEditingFile(false);
    } finally {
      setSavingFile(false);
    }
  };

  const handleOpenArtifact = async (art: ArtifactItem) => {
    setSelectedArtifact(art);
    setArtifactPreview(null);
    setLoadingArtifact(true);
    try {
      const res = await previewArtifact(art.path);
      setArtifactPreview(res);
    } catch (err) {
      setArtifactPreview({
        kind: 'binary',
        sizeBytes: 0,
        message: `加载失败：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setLoadingArtifact(false);
    }
  };

  const handleGoUpDir = () => {
    if (!currentDir) return;
    const parts = currentDir.split('/').filter(Boolean);
    parts.pop();
    setCurrentDir(parts.join('/'));
  };

  const tabs: { key: PanelSubTab; label: string; badge?: number }[] = [
    { key: 'review', label: 'Review', badge: pendingApprovals.length },
    { key: 'files', label: 'Files' },
    { key: 'terminal', label: 'Terminal' },
    { key: 'tasks', label: '后台任务', badge: runningTasks.length },
    { key: 'artifacts', label: '产物', badge: artifacts.length },
    { key: 'swarm', label: 'Swarm', badge: swarmWorkers.length },
  ];

  const currentApproval = pendingApprovals[0] ?? null;

  return (
    <View style={[styles.root, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
      {/* Scrollable Sub-Tab Bar */}
      <View style={styles.tabBarWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBar}>
          {tabs.map((t) => {
            const active = activeSubTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => {
                  setAuxiliaryView(t.key);
                  if (t.key !== 'files') {
                    setOpenedFilePath(null);
                    setIsEditingFile(false);
                  }
                  if (t.key !== 'tasks') setSelectedTask(null);
                  if (t.key !== 'artifacts') setSelectedArtifact(null);
                  if (t.key === 'tasks') {
                    refreshBackgroundTasks();
                    refreshSchedules();
                  }
                  if (t.key === 'artifacts') refreshArtifacts();
                  if (t.key === 'swarm') refreshSwarmWorkers();
                }}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
                {t.badge && t.badge > 0 ? (
                  <View style={styles.tabBadge}>
                    <Text style={styles.tabBadgeText}>{t.badge}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* TAB 1: REVIEW (Working Diff + Commit History + On-Demand Force-Ask Approval) */}
      {activeSubTab === 'review' && (
        <View style={styles.body}>
          <View style={styles.branchBanner}>
            <TouchableOpacity
              style={styles.branchSwitchTrigger}
              activeOpacity={0.75}
              onPress={() => {
                const next = !showBranches;
                setShowBranches(next);
                if (next) refreshGitBranches();
              }}
            >
              <GitBranch size={12} color={colors.cyanBright} />
              <Text style={styles.branchBannerText} numberOfLines={1}>
                {activeWorkspace
                  ? `${activeWorkspace.name} · ${currentGitBranch || activeWorkspace.branch}`
                  : '未连接工作区'}
              </Text>
            </TouchableOpacity>

            <View style={styles.bannerActions}>
              {diffFiles.length > 0 && (
                <TouchableOpacity
                  style={styles.miniActionBtn}
                  onPress={() => setShowCommitBox((v) => !v)}
                >
                  <GitCommitHorizontal size={12} color={colors.emeraldGlow} />
                  <Text style={styles.miniActionText}>提交</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.miniActionBtn}
                onPress={() => {
                  refreshWorkspaceData();
                  refreshGitCommits();
                }}
              >
                <RefreshCw size={12} color={colors.cyanBright} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Sub-mode Toggle: Uncommitted Changes vs Recent Commit History */}
          {!selectedCommit && (
            <View style={styles.reviewModeRow}>
              <TouchableOpacity
                style={[
                  styles.reviewModePill,
                  effectiveReviewMode === 'working' && styles.reviewModePillActive,
                ]}
                onPress={() => setReviewSubMode('working')}
              >
                <Text
                  style={[
                    styles.reviewModeText,
                    effectiveReviewMode === 'working' && styles.reviewModeTextActive,
                  ]}
                >
                  未提交变更 ({diffFiles.length})
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.reviewModePill,
                  effectiveReviewMode === 'history' && styles.reviewModePillActive,
                ]}
                onPress={() => {
                  setReviewSubMode('history');
                  if (gitCommits.length === 0) refreshGitCommits();
                }}
              >
                <Text
                  style={[
                    styles.reviewModeText,
                    effectiveReviewMode === 'history' && styles.reviewModeTextActive,
                  ]}
                >
                  提交历史 ({gitCommits.length})
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Inline Branch Switcher */}
          {showBranches && (
            <View style={styles.branchPickerBox}>
              <Text style={styles.branchPickerLabel}>切换 Git 分支</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.branchChips}>
                {gitBranches.length === 0 ? (
                  <Text style={styles.emptySub}>暂无可切换分支</Text>
                ) : (
                  gitBranches.map((br) => {
                    const isCur = br === (currentGitBranch || activeWorkspace?.branch);
                    return (
                      <TouchableOpacity
                        key={br}
                        style={[styles.branchChip, isCur && styles.branchChipActive]}
                        onPress={() => {
                          setShowBranches(false);
                          if (!isCur) checkoutGitBranch(br);
                        }}
                      >
                        <Text style={[styles.branchChipText, isCur && { color: colors.cyanBright }]}>
                          {br}
                        </Text>
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            </View>
          )}

          {/* Custom Commit Message Row */}
          {showCommitBox && (
            <View style={styles.createFileRow}>
              <TextInput
                style={styles.termInput}
                value={commitMsg}
                onChangeText={setCommitMsg}
                placeholder="输入 Commit Message（留空使用默认）"
                placeholderTextColor={colors.textMuted}
              />
              <TouchableOpacity
                style={styles.runBtn}
                onPress={() => {
                  commitWorkspaceDiff(commitMsg);
                  setCommitMsg('');
                  setShowCommitBox(false);
                }}
              >
                <CheckCircle2 size={15} color={colors.textInverse} />
              </TouchableOpacity>
            </View>
          )}

          {/* Commit Diff Inspector */}
          {selectedCommit ? (
            <>
              <TouchableOpacity
                style={styles.fileBackBar}
                activeOpacity={0.75}
                onPress={() => {
                  setSelectedCommit(null);
                  setCommitDiffFiles([]);
                }}
              >
                <ChevronLeft size={16} color={colors.cyanBright} />
                <Text style={styles.commitHashTag}>{selectedCommit.shortHash}</Text>
                <Text style={styles.fileBackPath} numberOfLines={1}>
                  {selectedCommit.subject}
                </Text>
              </TouchableOpacity>

              {loadingCommitDiff ? (
                <View style={styles.centerLoading}>
                  <ActivityIndicator size="small" color={colors.cyanBright} />
                  <Text style={styles.emptySub}>正在加载提交 Diff...</Text>
                </View>
              ) : commitDiffFiles.length > 0 ? (
                <SmartDiffView
                  files={commitDiffFiles}
                  expanded
                  onToggleExpand={() => undefined}
                />
              ) : (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>该提交无文本代码差异</Text>
                </View>
              )}
            </>
          ) : effectiveReviewMode === 'working' ? (
            diffFiles.length > 0 ? (
              <>
                <SmartDiffView
                  files={diffFiles}
                  expanded={!currentApproval || diffExpanded}
                  onToggleExpand={() => setDiffExpanded((v) => !v)}
                />
                {(!diffExpanded || !currentApproval) && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ flexGrow: 0 }}
                    contentContainerStyle={styles.discardRow}
                  >
                    {diffFiles.map((df) => (
                      <TouchableOpacity
                        key={df.id}
                        style={styles.discardPill}
                        onPress={() => discardGitFile(df.path)}
                      >
                        <RotateCcw size={10} color={colors.coral} />
                        <Text style={styles.discardText} numberOfLines={1}>
                          撤销 {df.path.split('/').pop()}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </>
            ) : (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>当前工作区干净，无未提交改动</Text>
                <Text style={styles.emptySub}>可切换至「提交历史」查看最近 Commit 的代码 Diff。</Text>
              </View>
            )
          ) : (
            <ScrollView style={styles.fileList} contentContainerStyle={styles.taskListContent}>
              {isLoadingCommits ? (
                <View style={styles.centerLoading}>
                  <ActivityIndicator size="small" color={colors.cyanBright} />
                  <Text style={styles.emptySub}>正在加载 Git 提交记录...</Text>
                </View>
              ) : gitCommits.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>暂无 Git 提交记录</Text>
                  <Text style={styles.emptySub}>请确认当前项目目录已初始化 Git 仓库。</Text>
                </View>
              ) : (
                gitCommits.map((c) => (
                  <TouchableOpacity
                    key={c.hash}
                    style={styles.commitCard}
                    activeOpacity={0.8}
                    onPress={() => handleSelectCommit(c)}
                  >
                    <View style={styles.taskTopRow}>
                      <Text style={styles.commitHashTag}>{c.shortHash}</Text>
                      <Text style={styles.commitSubject} numberOfLines={1}>
                        {c.subject}
                      </Text>
                      <ChevronRight size={14} color={colors.textMuted} />
                    </View>
                    <Text style={styles.taskMetaText}>
                      {c.author} · {c.date}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          )}

          {/* On-Demand Force-Ask Approval Card (hidden when no pending approvals!) */}
          {currentApproval && !diffExpanded && !selectedCommit && (
            <View style={styles.approvalArea}>
              <SwipeApprovalCard
                request={currentApproval}
                queueIndex={0}
                queueTotal={pendingApprovals.length}
                onApprove={() => resolveApproval(currentApproval.id, 'approved')}
                onDeny={() => resolveApproval(currentApproval.id, 'denied')}
                onFork={() => resolveApproval(currentApproval.id, 'forked')}
                onInspect={() => setInspectApproval(currentApproval)}
              />
            </View>
          )}
        </View>
      )}

      {/* TAB 2: OPEN FILE (Recursive File Tree + Smart Image/Text Preview + Online Edit) */}
      {activeSubTab === 'files' && (
        <View style={styles.body}>
          {openedFilePath ? (
            <>
              <View style={styles.fileBackBar}>
                <TouchableOpacity
                  style={styles.taskBackLeft}
                  activeOpacity={0.75}
                  onPress={() => {
                    setOpenedFilePath(null);
                    setFilePreview(null);
                    setIsEditingFile(false);
                  }}
                >
                  <ChevronLeft size={16} color={colors.cyanBright} />
                  <Text style={styles.fileBackPath} numberOfLines={1}>
                    {openedFilePath}
                  </Text>
                </TouchableOpacity>

                {filePreview?.kind === 'text' && !isEditingFile && (
                  <TouchableOpacity
                    style={styles.miniActionBtn}
                    onPress={() => {
                      setEditDraft(filePreview.content ?? '');
                      setIsEditingFile(true);
                    }}
                  >
                    <Edit3 size={12} color={colors.cyanBright} />
                    <Text style={[styles.miniActionText, { color: colors.cyanBright }]}>编辑</Text>
                  </TouchableOpacity>
                )}

                {isEditingFile && (
                  <TouchableOpacity
                    style={styles.miniActionBtn}
                    onPress={handleSaveFile}
                    disabled={savingFile}
                  >
                    {savingFile ? (
                      <ActivityIndicator size="small" color={colors.emeraldGlow} />
                    ) : (
                      <Save size={12} color={colors.emeraldGlow} />
                    )}
                    <Text style={styles.miniActionText}>保存</Text>
                  </TouchableOpacity>
                )}
              </View>

              {isEditingFile ? (
                <TextInput
                  style={styles.codeEditorInput}
                  value={editDraft}
                  onChangeText={setEditDraft}
                  multiline
                  textAlignVertical="top"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              ) : (
                <>
                  <ScrollView style={styles.codeViewer} contentContainerStyle={styles.codeViewerContent}>
                    {loadingFile ? (
                      <View style={styles.centerLoading}>
                        <ActivityIndicator size="small" color={colors.cyanBright} />
                        <Text style={styles.emptySub}>正在检测并加载文件预览...</Text>
                      </View>
                    ) : filePreview?.kind === 'image' && filePreview.base64 ? (
                      <View style={styles.imagePreviewWrap}>
                        <Image
                          source={{
                            uri: `data:${filePreview.mimeType || 'image/png'};base64,${filePreview.base64}`,
                          }}
                          style={styles.imagePreview}
                          resizeMode="contain"
                        />
                      </View>
                    ) : filePreview?.kind === 'binary' ? (
                      <View style={styles.binaryBox}>
                        <FileWarning size={32} color={colors.amber} />
                        <Text style={styles.emptyTitle}>不支持预览二进制文件</Text>
                        <Text style={styles.emptySub}>
                          {filePreview.message || '该文件为二进制格式，已跳过原始字节展示。'}
                        </Text>
                        {filePreview.mimeType ? (
                          <Text style={styles.binaryMeta}>{filePreview.mimeType}</Text>
                        ) : null}
                      </View>
                    ) : (
                      <>
                        {filePreview?.truncated && (
                          <Text style={styles.truncatedBanner}>仅展示前 100 KB 文本内容</Text>
                        )}
                        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                          <Text style={styles.codeViewerText} selectable>
                            {filePreview?.content || '（空文件）'}
                          </Text>
                        </ScrollView>
                      </>
                    )}
                  </ScrollView>

                  <View style={styles.fileDownloadBar}>
                    <TouchableOpacity
                      style={[styles.downloadLocalBtn, downloadingFile && { opacity: 0.7 }]}
                      activeOpacity={0.85}
                      disabled={downloadingFile}
                      onPress={handleDownloadFile}
                    >
                      {downloadingFile ? (
                        <ActivityIndicator size="small" color={colors.textInverse} />
                      ) : (
                        <Download size={15} color={colors.textInverse} />
                      )}
                      <Text style={styles.downloadLocalBtnText}>
                        {downloadingFile
                          ? downloadPercent !== null && downloadPercent > 0
                            ? `正在下载到手机 ${downloadPercent}%...`
                            : '正在连接并下载...'
                          : filePreview?.sizeBytes
                            ? `保存到本地 (${filePreview.sizeBytes >= 1024 * 1024 ? `${(filePreview.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : filePreview.sizeBytes >= 1024 ? `${(filePreview.sizeBytes / 1024).toFixed(1)} KB` : `${filePreview.sizeBytes} B`})`
                            : '保存到本地'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </>
          ) : (
            <>
              <View style={styles.branchBanner}>
                {currentDir ? (
                  <TouchableOpacity
                    style={styles.upDirBtn}
                    activeOpacity={0.75}
                    onPress={handleGoUpDir}
                  >
                    <ChevronLeft size={14} color={colors.cyanBright} />
                    <Text style={styles.upDirText}>上一级</Text>
                  </TouchableOpacity>
                ) : null}
                <Text style={styles.branchBannerText} numberOfLines={1}>
                  {activeWorkspace
                    ? currentDir
                      ? `${activeWorkspace.name}/${currentDir}`
                      : `${activeWorkspace.name} · ${activeWorkspace.branch}`
                    : '未连接工作区'}
                </Text>
                <TouchableOpacity onPress={() => loadDirectory(currentDir)} disabled={loadingDir}>
                  {loadingDir ? (
                    <ActivityIndicator size="small" color={colors.cyanBright} />
                  ) : (
                    <RefreshCw size={13} color={colors.cyanBright} />
                  )}
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.fileList} contentContainerStyle={styles.fileListContent}>
                {loadingDir ? (
                  <View style={styles.centerLoading}>
                    <ActivityIndicator size="small" color={colors.cyanBright} />
                    <Text style={styles.emptySub}>正在读取目录...</Text>
                  </View>
                ) : (dirEntries.length > 0 ? dirEntries : currentDir ? [] : files).length === 0 ? (
                  <Text style={[styles.emptySub, { padding: 14 }]}>
                    {currentDir ? '该子目录为空' : '暂无文件列表，请先连接工作区或点击刷新。'}
                  </Text>
                ) : (
                  (dirEntries.length > 0 ? dirEntries : currentDir ? [] : files).map((f) => {
                    const isImage = /\.(png|jpe?g|gif|webp|bmp|ico)$/i.test(f.name);
                    return (
                      <TouchableOpacity
                        key={f.id}
                        style={styles.fileRow}
                        activeOpacity={0.75}
                        onPress={() => {
                          if (f.type === 'dir') {
                            setCurrentDir(f.path);
                          } else {
                            handleOpenFile(f.path);
                          }
                        }}
                      >
                        {f.type === 'dir' ? (
                          <Folder size={14} color={colors.cyanBright} />
                        ) : isImage ? (
                          <ImageIcon size={14} color={colors.emeraldGlow} />
                        ) : (
                          <FileCode2 size={14} color={colors.textSecondary} />
                        )}
                        <Text style={styles.fileName} numberOfLines={1}>
                          {f.name}
                        </Text>

                        {f.gitStatus && (
                          <View
                            style={[
                              styles.gitBadge,
                              f.gitStatus === 'modified'
                                ? styles.gitModified
                                : f.gitStatus === 'active'
                                  ? styles.gitActive
                                  : styles.gitUntracked,
                            ]}
                          >
                            <Text style={styles.gitBadgeText}>
                              {f.gitStatus === 'modified' ? 'M' : f.gitStatus === 'active' ? 'A' : 'U'}
                            </Text>
                          </View>
                        )}
                        {f.type === 'dir' && <ChevronRight size={14} color={colors.textMuted} />}
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>

              {showCreateFile && (
                <View style={styles.createFileRow}>
                  <TextInput
                    style={styles.termInput}
                    value={newFileName}
                    onChangeText={setNewFileName}
                    placeholder={currentDir ? `在 ${currentDir}/ 下新建文件` : '输入相对路径，如 src/util.ts'}
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    style={styles.runBtn}
                    onPress={() => {
                      const target =
                        currentDir && !newFileName.includes('/')
                          ? `${currentDir}/${newFileName}`
                          : newFileName;
                      createWorkspaceFile(target);
                      setNewFileName('');
                      setShowCreateFile(false);
                      setTimeout(() => loadDirectory(currentDir), 600);
                    }}
                  >
                    <CheckCircle2 size={15} color={colors.textInverse} />
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.fileActionsRow}>
                <TouchableOpacity
                  style={styles.fileActionBtn}
                  onPress={() => setShowCreateFile((v) => !v)}
                >
                  <FilePlus2 size={13} color={colors.cyanBright} />
                  <Text style={styles.fileActionText}>新建文件</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.fileActionBtn} onPress={() => commitWorkspaceDiff()}>
                  <GitCommitHorizontal size={13} color={colors.emeraldGlow} />
                  <Text style={styles.fileActionText}>提交 Diff</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.fileActionBtn}
                  onPress={() => setAuxiliaryView('terminal')}
                >
                  <Terminal size={13} color={colors.amber} />
                  <Text style={styles.fileActionText}>终端</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      )}

      {/* TAB 3: LIVE TERMINAL */}
      {activeSubTab === 'terminal' && (
        <View style={styles.body}>
          <ScrollView
            ref={termScrollRef}
            style={styles.termBox}
            contentContainerStyle={styles.termContent}
            keyboardShouldPersistTaps="handled"
          >
            {terminalLines.length === 0 ? (
              <Text style={styles.emptySub}>在下方输入命令，即可在当前工作区实时执行。</Text>
            ) : (
              terminalLines.map((line) => {
                const lineColor =
                  line.stream === 'stderr'
                    ? colors.coral
                    : line.stream === 'cmd'
                      ? colors.cyanBright
                      : line.stream === 'sys'
                        ? colors.amber
                        : colors.diffAddText;
                return (
                  <Text key={line.id} style={[styles.termLine, { color: lineColor }]} selectable>
                    <Text style={styles.termTime}>{line.timestamp} </Text>
                    {line.text}
                  </Text>
                );
              })
            )}
          </ScrollView>

          <View style={styles.termInputRow}>
            <Text style={styles.promptPrefix}>$</Text>
            <TextInput
              style={styles.termInput}
              value={cmdInput}
              onChangeText={setCmdInput}
              placeholder="在工作区执行命令..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              onSubmitEditing={() => {
                runTerminalCommand(cmdInput);
                setCmdInput('');
              }}
            />
            <TouchableOpacity
              style={styles.runBtn}
              onPress={() => {
                runTerminalCommand(cmdInput);
                setCmdInput('');
              }}
            >
              <Play size={14} color={colors.textInverse} />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* TAB 4: RUNNING BACKGROUND TASKS (with Kill) + SCHEDULES */}
      {activeSubTab === 'tasks' && (
        <View style={styles.body}>
          {selectedTask ? (
            <>
              <View style={styles.fileBackBar}>
                <TouchableOpacity
                  style={styles.taskBackLeft}
                  activeOpacity={0.75}
                  onPress={() => setSelectedTask(null)}
                >
                  <ChevronLeft size={16} color={colors.cyanBright} />
                  <Text style={styles.fileBackPath} numberOfLines={1}>
                    {selectedTask.name}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => handleOpenTaskLog(selectedTask)}>
                  <RefreshCw size={13} color={colors.cyanBright} />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.codeViewer} contentContainerStyle={styles.codeViewerContent}>
                {loadingTaskLog ? (
                  <View style={styles.centerLoading}>
                    <ActivityIndicator size="small" color={colors.cyanBright} />
                    <Text style={styles.emptySub}>正在拉取任务日志...</Text>
                  </View>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <Text style={styles.codeViewerText} selectable>
                      {taskLogContent}
                    </Text>
                  </ScrollView>
                )}
              </ScrollView>
            </>
          ) : (
            <>
              <View style={styles.branchBanner}>
                <Text style={styles.branchBannerText} numberOfLines={1}>
                  运行中任务 ({runningTasks.length}) · 定时调度 ({schedules.length})
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    refreshBackgroundTasks();
                    refreshSchedules();
                  }}
                  disabled={isLoadingTasks}
                >
                  {isLoadingTasks ? (
                    <ActivityIndicator size="small" color={colors.cyanBright} />
                  ) : (
                    <RefreshCw size={13} color={colors.cyanBright} />
                  )}
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.fileList} contentContainerStyle={styles.taskListContent}>
                {runningTasks.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyTitle}>当前无运行中的后台任务</Text>
                    <Text style={styles.emptySub}>
                      仅展示正在远端实时运行的后台进程（如 dev server、HTTP 服务、编译任务等）。
                    </Text>
                  </View>
                ) : (
                  runningTasks.map((task) => (
                    <View key={task.id} style={styles.taskCard}>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => handleOpenTaskLog(task)}
                        style={{ gap: 5 }}
                      >
                        <View style={styles.taskTopRow}>
                          <Text style={styles.taskName} numberOfLines={1}>
                            {task.name}
                          </Text>
                          <View style={[styles.taskStatusBadge, styles.taskRunning]}>
                            <Text style={[styles.taskStatusText, { color: colors.emeraldGlow }]}>
                              运行中
                            </Text>
                          </View>
                          {task.pid ? (
                            <TouchableOpacity
                              style={styles.killBtn}
                              onPress={() => killTask(task.pid!)}
                            >
                              <Square size={10} color={colors.coral} fill={colors.coral} />
                              <Text style={styles.killBtnText}>停止</Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>

                        <View style={styles.taskMetaRow}>
                          <Clock size={11} color={colors.textMuted} />
                          <Text style={styles.taskMetaText}>
                            {task.pid ? `PID ${task.pid} · ` : ''}
                            {task.updatedAt || '运行中'}
                          </Text>
                        </View>

                        {!!task.preview && (
                          <Text style={styles.taskPreview} numberOfLines={2}>
                            {task.preview}
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  ))
                )}

                {schedules.length > 0 && (
                  <View style={styles.scheduleSection}>
                    <View style={styles.taskMetaRow}>
                      <CalendarClock size={13} color={colors.cyanBright} />
                      <Text style={styles.scheduleHeader}>定时任务 (/schedule)</Text>
                    </View>
                    {schedules.map((sc) => (
                      <View key={sc.id} style={styles.taskCard}>
                        <View style={styles.taskTopRow}>
                          <Text style={styles.taskName}>{sc.expression}</Text>
                          <Text style={[styles.taskStatusText, { color: colors.cyanBright }]}>
                            {sc.status}
                          </Text>
                        </View>
                        <Text style={styles.taskPreview} numberOfLines={2}>
                          {sc.prompt || '周期调度任务'}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </ScrollView>
            </>
          )}
        </View>
      )}

      {/* TAB 5: ARTIFACTS VIEWER (Plans, Reports, Screenshots) */}
      {activeSubTab === 'artifacts' && (
        <View style={styles.body}>
          {selectedArtifact ? (
            <>
              <View style={styles.fileBackBar}>
                <TouchableOpacity
                  style={styles.taskBackLeft}
                  activeOpacity={0.75}
                  onPress={() => {
                    setSelectedArtifact(null);
                    setArtifactPreview(null);
                  }}
                >
                  <ChevronLeft size={16} color={colors.cyanBright} />
                  <Text style={styles.fileBackPath} numberOfLines={1}>
                    {selectedArtifact.name}
                  </Text>
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.codeViewer} contentContainerStyle={styles.codeViewerContent}>
                {loadingArtifact ? (
                  <View style={styles.centerLoading}>
                    <ActivityIndicator size="small" color={colors.cyanBright} />
                    <Text style={styles.emptySub}>正在加载产物内容...</Text>
                  </View>
                ) : artifactPreview?.kind === 'image' && artifactPreview.base64 ? (
                  <View style={styles.imagePreviewWrap}>
                    <Image
                      source={{
                        uri: `data:${artifactPreview.mimeType || 'image/png'};base64,${artifactPreview.base64}`,
                      }}
                      style={styles.imagePreview}
                      resizeMode="contain"
                    />
                  </View>
                ) : artifactPreview?.kind === 'text' ? (
                  selectedArtifact.kind === 'markdown' ? (
                    <MarkdownMessage content={artifactPreview.content || ''} />
                  ) : (
                    <Text style={styles.codeViewerText} selectable>
                      {artifactPreview.content || ''}
                    </Text>
                  )
                ) : (
                  <View style={styles.binaryBox}>
                    <FileWarning size={28} color={colors.amber} />
                    <Text style={styles.emptySub}>
                      {artifactPreview?.message || '暂不支持预览该产物'}
                    </Text>
                  </View>
                )}
              </ScrollView>
            </>
          ) : (
            <>
              <View style={styles.branchBanner}>
                <Text style={styles.branchBannerText} numberOfLines={1}>
                  会话产物 Artifacts ({artifacts.length})
                </Text>
                <TouchableOpacity onPress={() => refreshArtifacts()} disabled={isLoadingArtifacts}>
                  {isLoadingArtifacts ? (
                    <ActivityIndicator size="small" color={colors.cyanBright} />
                  ) : (
                    <RefreshCw size={13} color={colors.cyanBright} />
                  )}
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.fileList} contentContainerStyle={styles.taskListContent}>
                {artifacts.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyTitle}>当前会话暂无产物文档</Text>
                    <Text style={styles.emptySub}>
                      当 agy 生成计划书、分析报告或截图（/plan、/artifact）时将在此展示。
                    </Text>
                  </View>
                ) : (
                  artifacts.map((art) => (
                    <TouchableOpacity
                      key={art.id}
                      style={styles.taskCard}
                      activeOpacity={0.8}
                      onPress={() => handleOpenArtifact(art)}
                    >
                      <View style={styles.taskTopRow}>
                        {art.kind === 'image' ? (
                          <ImageIcon size={14} color={colors.emeraldGlow} />
                        ) : (
                          <FileText size={14} color={colors.cyanBright} />
                        )}
                        <Text style={styles.taskName} numberOfLines={1}>
                          {art.name}
                        </Text>
                        <ChevronRight size={14} color={colors.textMuted} />
                      </View>
                      <Text style={styles.taskMetaText}>
                        {art.updatedAt} · {Math.max(1, Math.round(art.sizeBytes / 1024))} KB
                      </Text>
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
            </>
          )}
        </View>
      )}

      {/* TAB 6: SWARM VISUAL BOARD */}
      {activeSubTab === 'swarm' && (
        <View style={styles.body}>
          <View style={styles.branchBanner}>
            <View style={styles.branchSwitchTrigger}>
              <Users size={13} color={colors.cyanBright} />
              <Text style={styles.branchBannerText}>Swarm 协作看板 ({swarmWorkers.length})</Text>
            </View>
            <View style={styles.bannerActions}>
              <TouchableOpacity style={styles.miniActionBtn} onPress={() => openSwarmSheet('')}>
                <Network size={12} color={colors.emeraldGlow} />
                <Text style={styles.miniActionText}>新建 Swarm</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.miniActionBtn} onPress={refreshSwarmWorkers}>
                <RefreshCw size={12} color={colors.cyanBright} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={styles.fileList} contentContainerStyle={styles.taskListContent}>
            {swarmWorkers.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>当前会话无活跃 Swarm Worker</Text>
                <Text style={styles.emptySub}>
                  点击右上角「新建 Swarm」或在对话框发送 /swarm 启动多智能体协同分工。
                </Text>
              </View>
            ) : (
              swarmWorkers.map((w) => (
                <View key={w.id} style={styles.taskCard}>
                  <View style={styles.taskTopRow}>
                    <Text style={styles.taskName} numberOfLines={1}>
                      @{w.name} ({w.role})
                    </Text>
                    <View
                      style={[
                        styles.taskStatusBadge,
                        w.status === 'working' ? styles.taskRunning : styles.taskDone,
                      ]}
                    >
                      <Text
                        style={[
                          styles.taskStatusText,
                          { color: w.status === 'working' ? colors.emeraldGlow : colors.textSecondary },
                        ]}
                      >
                        {w.status}
                      </Text>
                    </View>
                  </View>
                  {!!w.model && <Text style={styles.taskMetaText}>模型：{w.model}</Text>}
                  {!!w.task && (
                    <Text style={styles.taskPreview} numberOfLines={2}>
                      {w.task}
                    </Text>
                  )}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    gap: 10,
  },
  tabBarWrap: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
  },
  tabBar: {
    flexDirection: 'row',
    gap: 3,
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.sm,
  },
  tabPillActive: {
    backgroundColor: colors.cardHover,
  },
  tabText: {
    color: colors.textMuted,
    fontSize: 11.5,
    fontWeight: '700',
  },
  tabTextActive: {
    color: colors.cyanBright,
  },
  tabBadge: {
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  tabBadgeText: {
    color: colors.textInverse,
    fontSize: 9,
    fontWeight: '800',
  },
  body: {
    flex: 1,
    gap: 9,
  },
  emptyBox: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 6,
  },
  emptyApprovalCard: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderEmerald,
    padding: spacing.md,
    alignItems: 'center',
    gap: 5,
  },
  approvalArea: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  emptySub: {
    color: colors.textSecondary,
    fontSize: 11.5,
    textAlign: 'center',
    lineHeight: 17,
  },
  branchBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 11,
    paddingVertical: 8,
    gap: 8,
  },
  branchSwitchTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  branchBannerText: {
    color: colors.cyanBright,
    fontFamily: monoFont,
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  bannerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  miniActionText: {
    color: colors.emeraldGlow,
    fontSize: 11,
    fontWeight: '700',
  },
  branchPickerBox: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderBlue,
    padding: 9,
    gap: 6,
  },
  branchPickerLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  branchChips: {
    gap: 6,
  },
  branchChip: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  branchChipActive: {
    borderColor: colors.cyanBright,
    backgroundColor: colors.blueDim,
  },
  branchChipText: {
    color: colors.textSecondary,
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '600',
  },
  discardRow: {
    gap: 6,
    paddingVertical: 2,
  },
  discardPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    borderRadius: radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  discardText: {
    color: colors.coral,
    fontSize: 10.5,
    fontWeight: '600',
    maxWidth: 120,
  },
  fileBackBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderBlue,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  fileBackPath: {
    color: colors.textPrimary,
    fontFamily: monoFont,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  codeViewer: {
    flex: 1,
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  codeViewerContent: {
    padding: 12,
  },
  codeViewerText: {
    color: '#D8E2F0',
    fontFamily: monoFont,
    fontSize: 11.5,
    lineHeight: 17,
  },
  codeEditorInput: {
    flex: 1,
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.cyanBright,
    color: '#E2E8F0',
    fontFamily: monoFont,
    fontSize: 11.5,
    lineHeight: 17,
    padding: 12,
  },
  centerLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 24,
  },
  fileList: {
    flex: 1,
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fileListContent: {
    paddingVertical: 4,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.08)',
  },
  upDirBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.bgElevated,
    borderRadius: radii.sm,
    paddingHorizontal: 7,
    paddingVertical: 3,
    marginRight: 6,
  },
  upDirText: {
    color: colors.cyanBright,
    fontSize: 11,
    fontWeight: '700',
  },
  imagePreviewWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  imagePreview: {
    width: '100%',
    height: 360,
    borderRadius: radii.md,
    backgroundColor: colors.bgDeep,
  },
  binaryBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 16,
    gap: 8,
  },
  binaryMeta: {
    color: colors.textMuted,
    fontFamily: monoFont,
    fontSize: 11,
  },
  truncatedBanner: {
    color: colors.amber,
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 8,
  },
  fileDownloadBar: {
    paddingTop: 2,
  },
  downloadLocalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.cyanPill,
    borderRadius: radii.md,
    paddingVertical: 11,
  },
  downloadLocalBtnText: {
    color: colors.textInverse,
    fontSize: 13,
    fontWeight: '800',
  },
  fileName: {
    color: colors.textPrimary,
    fontFamily: monoFont,
    fontSize: 12,
    flex: 1,
  },
  gitBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: radii.pill,
  },
  gitModified: {
    backgroundColor: colors.amberDim,
  },
  gitActive: {
    backgroundColor: colors.emeraldDim,
  },
  gitUntracked: {
    backgroundColor: colors.blueDim,
  },
  gitBadgeText: {
    color: colors.textPrimary,
    fontSize: 9.5,
    fontWeight: '700',
  },
  createFileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    paddingHorizontal: 10,
    height: 42,
    gap: 8,
  },
  fileActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  fileActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
  },
  fileActionText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  termBox: {
    flex: 1,
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  termContent: {
    padding: 12,
    gap: 4,
  },
  termLine: {
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 16.5,
  },
  termTime: {
    color: colors.textMuted,
  },
  termInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    height: 44,
    gap: 8,
  },
  promptPrefix: {
    color: colors.emeraldGlow,
    fontFamily: monoFont,
    fontSize: 14,
    fontWeight: '700',
  },
  termInput: {
    flex: 1,
    color: colors.textPrimary,
    fontFamily: monoFont,
    fontSize: 12.5,
  },
  runBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: colors.cyanPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskBackLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  taskListContent: {
    padding: 8,
    gap: 8,
  },
  taskCard: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 11,
    gap: 5,
  },
  taskTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  taskName: {
    color: colors.textPrimary,
    fontFamily: monoFont,
    fontSize: 12.5,
    fontWeight: '700',
    flex: 1,
  },
  taskStatusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  taskRunning: {
    backgroundColor: colors.emeraldDim,
  },
  taskDone: {
    backgroundColor: colors.bgElevated,
  },
  taskStatusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  killBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(248, 113, 113, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    borderRadius: radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  killBtnText: {
    color: colors.coral,
    fontSize: 10,
    fontWeight: '700',
  },
  taskMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  taskMetaText: {
    color: colors.textMuted,
    fontSize: 10.5,
  },
  taskPreview: {
    color: colors.textSecondary,
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 16,
  },
  scheduleSection: {
    marginTop: 6,
    gap: 7,
  },
  scheduleHeader: {
    color: colors.cyanBright,
    fontSize: 12,
    fontWeight: '700',
  },
  reviewModeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  reviewModePill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: radii.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reviewModePillActive: {
    backgroundColor: colors.blueDim,
    borderColor: colors.borderBlue,
  },
  reviewModeText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  reviewModeTextActive: {
    color: colors.cyanBright,
  },
  commitCard: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 11,
    gap: 5,
  },
  commitHashTag: {
    color: colors.emeraldGlow,
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: colors.emeraldDim,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 5,
  },
  commitSubject: {
    color: colors.textPrimary,
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
  },
});
