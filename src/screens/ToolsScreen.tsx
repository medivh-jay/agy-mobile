import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import {
  BookOpen,
  Bot,
  Box,
  ChevronRight,
  Database,
  FileText,
  Folder,
  FolderGit2,
  GitBranch,
  Globe,
  ListChecks,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Webhook,
  Workflow,
  Wrench,
} from 'lucide-react-native';
import { POLICY_LABELS } from '../services/presets';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';
import { McpPolicy, McpTool, PermissionMode } from '../types/acp';

const PERMISSION_MODES: {
  key: PermissionMode;
  label: string;
  desc: string;
}[] = [
  { key: 'strict', label: '严格审批', desc: '高危命令与写入均弹出 Force-Ask 审批卡片' },
  { key: 'accept-edits', label: '自动编辑', desc: '自动允许文件编辑，终端命令仍需确认' },
  { key: 'auto', label: 'Auto 自动', desc: '自动放行 ACP 权限请求，免手动点击审批' },
  { key: 'bypass', label: 'Bypass 跳过', desc: '使用 --dangerously-skip-permissions 启动 agy acp 跳过全部权限检查' },
];

type ToolsTab = 'mcp' | 'plugins' | 'custom';

function renderMcpIcon(icon: McpTool['icon']) {
  switch (icon) {
    case 'terminal':
      return <Terminal size={17} color={colors.emeraldGlow} />;
    case 'folder':
      return <Folder size={17} color={colors.coral} />;
    case 'globe':
      return <Globe size={17} color={colors.cyanBright} />;
    case 'git':
      return <GitBranch size={17} color={colors.amber} />;
    case 'database':
      return <Database size={17} color={colors.purple} />;
    case 'box':
      return <Box size={17} color={colors.textMuted} />;
  }
}

function policyColor(policy: McpPolicy): string {
  if (policy === 'ON') return colors.emeraldGlow;
  if (policy === 'Force-Ask') return colors.coral;
  return colors.textMuted;
}

export const ToolsScreen: React.FC = () => {
  const {
    activeWorkspace,
    mcpTools,
    isLoadingMcp,
    refreshRemoteMcpServers,
    toggleMcpTool,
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
    acpLaunchOptions,
    updateAcpLaunchOptions,
    permissionMode,
    setPermissionMode,
    backgroundTasks,
    artifacts,
    setAuxiliaryView,
  } = useAcp();

  const sheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['74%', '94%'], []);

  const [activeToolsTab, setActiveToolsTab] = useState<ToolsTab>('mcp');
  const [query, setQuery] = useState('');

  // Add MCP inline form
  const [showAddMcp, setShowAddMcp] = useState(false);
  const [mcpName, setMcpName] = useState('');
  const [mcpTarget, setMcpTarget] = useState('');
  const [mcpTransport, setMcpTransport] = useState<'http' | 'stdio'>('http');

  // Install Plugin inline form
  const [showInstallPlugin, setShowInstallPlugin] = useState(false);
  const [pluginTarget, setPluginTarget] = useState('');

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return mcpTools;
    return mcpTools.filter(
      (t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q),
    );
  }, [mcpTools, query]);

  const runningCount = backgroundTasks.filter((t) => t.status === 'running').length;

  return (
    <View style={styles.root}>
      {/* Upper Minimal Workspace Overview + Auxiliary Ecosystem Launchers */}
      <View style={styles.topArea}>
        <TouchableOpacity
          style={styles.overviewCard}
          activeOpacity={0.8}
          onPress={() => setAuxiliaryView('files')}
        >
          <View style={styles.overviewLeft}>
            <FolderGit2 size={16} color={colors.cyanBright} />
            <Text style={styles.overviewText} numberOfLines={1}>
              {activeWorkspace ? `${activeWorkspace.name} · ${activeWorkspace.branch}` : '尚未连接工作区'}
            </Text>
          </View>
          <ChevronRight size={17} color={colors.textMuted} />
        </TouchableOpacity>

        <View style={styles.auxLauncherRow}>
          <TouchableOpacity
            style={styles.auxPill}
            activeOpacity={0.8}
            onPress={() => setAuxiliaryView('artifacts')}
          >
            <FileText size={13} color={colors.emeraldGlow} />
            <Text style={styles.auxPillText}>
              产物{artifacts.length > 0 ? ` (${artifacts.length})` : ''}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.auxPill}
            activeOpacity={0.8}
            onPress={() => setAuxiliaryView('swarm')}
          >
            <Workflow size={13} color={colors.cyanBright} />
            <Text style={styles.auxPillText}>Swarm</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.auxPill}
            activeOpacity={0.8}
            onPress={() => setAuxiliaryView('tasks')}
          >
            <ListChecks size={13} color={colors.amber} />
            <Text style={styles.auxPillText}>
              任务{runningCount > 0 ? ` (${runningCount})` : ''}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom-Sheet Ecosystem Manager */}
      <BottomSheet
        ref={sheetRef}
        index={0}
        snapPoints={snapPoints}
        backgroundStyle={styles.sheetBg}
        handleIndicatorStyle={styles.handle}
      >
        <BottomSheetScrollView contentContainerStyle={styles.sheetContent}>
          {/* Permission / Execution Mode (Strict / Accept Edits / Auto / Bypass) */}
          <View style={styles.permCard}>
            <View style={styles.permHeader}>
              <View style={styles.sheetHeaderLeft}>
                {permissionMode === 'bypass' ? (
                  <ShieldAlert size={15} color={colors.amber} />
                ) : (
                  <ShieldCheck size={15} color={colors.emeraldGlow} />
                )}
                <Text style={styles.permTitle}>权限与执行模式</Text>
              </View>
              <Text
                style={[
                  styles.permBadge,
                  permissionMode === 'bypass' && { color: colors.amber },
                  permissionMode === 'auto' && { color: colors.emeraldGlow },
                ]}
              >
                {permissionMode.toUpperCase()}
              </Text>
            </View>

            <View style={styles.segmentWrap}>
              {PERMISSION_MODES.map((m) => {
                const active = permissionMode === m.key;
                const isDanger = m.key === 'bypass' && active;
                return (
                  <TouchableOpacity
                    key={m.key}
                    style={[
                      styles.segmentBtn,
                      active && styles.segmentBtnActive,
                      isDanger && styles.segmentBtnBypass,
                    ]}
                    onPress={() => setPermissionMode(m.key)}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        active && styles.segmentTextActive,
                        isDanger && { color: colors.amber },
                      ]}
                      numberOfLines={1}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.permDesc}>
              {PERMISSION_MODES.find((m) => m.key === permissionMode)?.desc}
            </Text>
          </View>

          {/* 3-Tab Switcher: MCP / Plugins / Customizations */}
          <View style={styles.subTabBar}>
            {(
              [
                { key: 'mcp', label: `MCP (${mcpTools.length})` },
                { key: 'plugins', label: `插件 (${plugins.length})` },
                { key: 'custom', label: `技能与规则 (${customizations.length})` },
              ] as { key: ToolsTab; label: string }[]
            ).map((t) => {
              const active = activeToolsTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.subTabBtn, active && styles.subTabBtnActive]}
                  onPress={() => {
                    setActiveToolsTab(t.key);
                    if (t.key === 'plugins') refreshPlugins();
                    if (t.key === 'custom') refreshCustomizations();
                  }}
                >
                  <Text style={[styles.subTabText, active && styles.subTabTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* SECTION 1: MCP SERVERS (list / toggle / add / remove) */}
          {activeToolsTab === 'mcp' && (
            <>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetHeaderLeft}>
                  <Wrench size={15} color={colors.cyanBright} />
                  <Text style={styles.sheetTitle}>远端 MCP 服务</Text>
                </View>
                <View style={styles.headerRight}>
                  <TouchableOpacity
                    style={styles.addBtn}
                    onPress={() => setShowAddMcp((v) => !v)}
                  >
                    <Plus size={13} color={colors.textInverse} />
                    <Text style={styles.addBtnText}>添加</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.refreshIconBtn}
                    onPress={refreshRemoteMcpServers}
                    disabled={isLoadingMcp}
                  >
                    {isLoadingMcp ? (
                      <ActivityIndicator size="small" color={colors.cyanBright} />
                    ) : (
                      <RefreshCw size={14} color={colors.cyanBright} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              {showAddMcp && (
                <View style={styles.formBox}>
                  <View style={styles.segmentWrap}>
                    {(['http', 'stdio'] as const).map((tr) => (
                      <TouchableOpacity
                        key={tr}
                        style={[styles.segmentBtn, mcpTransport === tr && styles.segmentBtnActive]}
                        onPress={() => setMcpTransport(tr)}
                      >
                        <Text
                          style={[styles.segmentText, mcpTransport === tr && styles.segmentTextActive]}
                        >
                          {tr.toUpperCase()}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    style={styles.formInput}
                    value={mcpName}
                    onChangeText={setMcpName}
                    placeholder="服务器名称，如 github"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                  />
                  <TextInput
                    style={styles.formInput}
                    value={mcpTarget}
                    onChangeText={setMcpTarget}
                    placeholder={
                      mcpTransport === 'http'
                        ? 'https://example.com/mcp'
                        : 'npx -y @modelcontextprotocol/server-filesystem /work'
                    }
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    style={styles.submitBtn}
                    onPress={async () => {
                      if (!mcpName.trim() || !mcpTarget.trim()) return;
                      await addMcpServer(mcpName.trim(), mcpTarget.trim(), mcpTransport);
                      setMcpName('');
                      setMcpTarget('');
                      setShowAddMcp(false);
                    }}
                  >
                    <Text style={styles.submitBtnText}>通过 agy mcp add 添加</Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.searchBox}>
                <Search size={15} color={colors.textMuted} />
                <TextInput
                  style={styles.searchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder={`搜索 ${mcpTools.length} 个远端 MCP 服务`}
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              {filteredTools.length === 0 ? (
                <View style={styles.emptyMcpBox}>
                  <Text style={styles.emptyMcpTitle}>远端暂未配置 MCP 服务</Text>
                  <Text style={styles.emptyMcpSub}>
                    点击右上角「添加」直接通过 agy mcp add 注册远端 MCP 服务器。
                  </Text>
                </View>
              ) : (
                <View style={styles.grid}>
                  {filteredTools.map((tool) => {
                    const isEnabled = tool.policy !== 'OFF';
                    return (
                      <View key={tool.id} style={styles.toolCard}>
                        <View style={styles.toolCardTop}>
                          <View style={styles.toolIconBox}>{renderMcpIcon(tool.icon)}</View>
                          <Switch
                            value={isEnabled}
                            onValueChange={() => toggleMcpTool(tool.id)}
                            trackColor={{ false: '#263145', true: colors.emerald }}
                            thumbColor="#F8FAFC"
                          />
                        </View>

                        <Text style={styles.toolName} numberOfLines={1}>
                          {tool.name}
                        </Text>
                        <Text style={styles.toolDesc} numberOfLines={1}>
                          {tool.description}
                        </Text>
                        <View style={styles.toolMetaRow}>
                          <Text style={[styles.toolPolicy, { color: policyColor(tool.policy) }]}>
                            {POLICY_LABELS[tool.policy] ?? tool.policy}
                          </Text>
                          <TouchableOpacity onPress={() => removeMcpServer(tool.name)}>
                            <Trash2 size={13} color={colors.coral} />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </>
          )}

          {/* SECTION 2: PLUGINS (list / enable / disable / install / uninstall) */}
          {activeToolsTab === 'plugins' && (
            <>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetHeaderLeft}>
                  <Package size={15} color={colors.cyanBright} />
                  <Text style={styles.sheetTitle}>已安装插件 (agy plugin)</Text>
                </View>
                <View style={styles.headerRight}>
                  <TouchableOpacity
                    style={styles.addBtn}
                    onPress={() => setShowInstallPlugin((v) => !v)}
                  >
                    <Plus size={13} color={colors.textInverse} />
                    <Text style={styles.addBtnText}>安装</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.refreshIconBtn}
                    onPress={refreshPlugins}
                    disabled={isLoadingPlugins}
                  >
                    {isLoadingPlugins ? (
                      <ActivityIndicator size="small" color={colors.cyanBright} />
                    ) : (
                      <RefreshCw size={14} color={colors.cyanBright} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              {showInstallPlugin && (
                <View style={styles.formBox}>
                  <TextInput
                    style={styles.formInput}
                    value={pluginTarget}
                    onChangeText={setPluginTarget}
                    placeholder="插件名、URL 或 plugin@marketplace"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity
                    style={styles.submitBtn}
                    onPress={async () => {
                      if (!pluginTarget.trim()) return;
                      await installPlugin(pluginTarget.trim());
                      setPluginTarget('');
                      setShowInstallPlugin(false);
                    }}
                  >
                    <Text style={styles.submitBtnText}>执行 agy plugin install</Text>
                  </TouchableOpacity>
                </View>
              )}

              {plugins.length === 0 ? (
                <View style={styles.emptyMcpBox}>
                  <Text style={styles.emptyMcpTitle}>暂无已安装插件</Text>
                  <Text style={styles.emptyMcpSub}>点击右上角刷新或安装新插件。</Text>
                </View>
              ) : (
                <View style={styles.listStack}>
                  {plugins.map((pl) => (
                    <View key={pl.name} style={styles.listCard}>
                      <View style={styles.listCardTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.toolName}>{pl.name}</Text>
                          <Text style={styles.toolDesc}>
                            v{pl.version || 'local'} · {pl.skills.length} Skills · {pl.mcpServers.length} MCP
                          </Text>
                        </View>
                        <Switch
                          value={pl.enabled}
                          onValueChange={(v) => togglePlugin(pl.name, v)}
                          trackColor={{ false: '#263145', true: colors.emerald }}
                          thumbColor="#F8FAFC"
                        />
                        <TouchableOpacity
                          style={styles.delIconBtn}
                          onPress={() => uninstallPlugin(pl.name)}
                        >
                          <Trash2 size={14} color={colors.coral} />
                        </TouchableOpacity>
                      </View>
                      {pl.skills.length > 0 && (
                        <Text style={styles.pluginSkills} numberOfLines={2}>
                          Skills: {pl.skills.join(', ')}
                        </Text>
                      )}
                    </View>
                  ))}
                </View>
              )}
            </>
          )}

          {/* SECTION 3: CUSTOMIZATIONS (Agents / Skills / Rules / Hooks) */}
          {activeToolsTab === 'custom' && (
            <>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetHeaderLeft}>
                  <Sparkles size={15} color={colors.purple} />
                  <Text style={styles.sheetTitle}>Agents / Skills / Rules / Hooks</Text>
                </View>
                <TouchableOpacity style={styles.refreshIconBtn} onPress={refreshCustomizations}>
                  <RefreshCw size={14} color={colors.cyanBright} />
                </TouchableOpacity>
              </View>

              {customizations.length === 0 ? (
                <View style={styles.emptyMcpBox}>
                  <Text style={styles.emptyMcpTitle}>暂未扫描到扩展项</Text>
                  <Text style={styles.emptyMcpSub}>连接 Coder Workspace 后自动扫描 Skills、Rules、Hooks 与自定义 Agents。</Text>
                </View>
              ) : (
                <View style={styles.listStack}>
                  {customizations.map((item) => {
                    const isActiveAgent = item.kind === 'agent' && acpLaunchOptions.agent === item.name;
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[styles.listCard, isActiveAgent && styles.listCardActive]}
                        activeOpacity={item.kind === 'agent' ? 0.8 : 1}
                        onPress={() => {
                          if (item.kind === 'agent') {
                            updateAcpLaunchOptions({
                              agent: isActiveAgent ? '' : item.name,
                            });
                          }
                        }}
                      >
                        <View style={styles.listCardTop}>
                          {item.kind === 'agent' ? (
                            <Bot size={15} color={colors.cyanBright} />
                          ) : item.kind === 'skill' ? (
                            <Sparkles size={15} color={colors.purple} />
                          ) : item.kind === 'rule' ? (
                            <BookOpen size={15} color={colors.emeraldGlow} />
                          ) : (
                            <Webhook size={15} color={colors.amber} />
                          )}
                          <Text style={[styles.toolName, { flex: 1 }]} numberOfLines={1}>
                            {item.name}
                          </Text>
                          <View style={styles.kindBadge}>
                            <Text style={styles.kindBadgeText}>
                              {isActiveAgent ? '当前 Agent' : item.kind.toUpperCase()}
                            </Text>
                          </View>
                        </View>
                        {!!item.description && (
                          <Text style={styles.toolDesc} numberOfLines={2}>
                            {item.description}
                          </Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </BottomSheetScrollView>
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  topArea: {
    paddingHorizontal: spacing.lg,
    gap: 9,
  },
  overviewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  overviewLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  overviewText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  auxLauncherRow: {
    flexDirection: 'row',
    gap: 8,
  },
  auxPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.cardSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: 9,
  },
  auxPillText: {
    color: colors.textPrimary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  sheetBg: {
    backgroundColor: colors.sheet,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
  },
  handle: {
    backgroundColor: colors.textMuted,
    width: 40,
  },
  sheetContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 28,
    gap: 11,
  },
  permCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 11,
    gap: 8,
  },
  permHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  permTitle: {
    color: colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  permBadge: {
    color: colors.cyanBright,
    fontSize: 10.5,
    fontWeight: '800',
  },
  permDesc: {
    color: colors.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: colors.bgDeep,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    gap: 3,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.cardHover,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  segmentBtnBypass: {
    backgroundColor: colors.amberDim,
    borderColor: colors.amber,
  },
  segmentText: {
    color: colors.textMuted,
    fontSize: 10.5,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: colors.textPrimary,
  },
  subTabBar: {
    flexDirection: 'row',
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    gap: 3,
  },
  subTabBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  subTabBtnActive: {
    backgroundColor: colors.cardHover,
  },
  subTabText: {
    color: colors.textMuted,
    fontSize: 11.5,
    fontWeight: '700',
  },
  subTabTextActive: {
    color: colors.cyanBright,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sheetTitle: {
    color: colors.textPrimary,
    fontSize: 14.5,
    fontWeight: '700',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.cyanPill,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  addBtnText: {
    color: colors.textInverse,
    fontSize: 11,
    fontWeight: '800',
  },
  refreshIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formBox: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderBlue,
    padding: 10,
    gap: 8,
  },
  formInput: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    fontFamily: monoFont,
    fontSize: 12,
    paddingHorizontal: 10,
    height: 38,
  },
  submitBtn: {
    backgroundColor: colors.cyanPill,
    borderRadius: radii.sm,
    paddingVertical: 9,
    alignItems: 'center',
  },
  submitBtnText: {
    color: colors.textInverse,
    fontSize: 12.5,
    fontWeight: '800',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    height: 38,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 12.5,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  toolCard: {
    width: '48%',
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 11,
    gap: 7,
  },
  toolCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toolIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: colors.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolName: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  toolDesc: {
    color: colors.textMuted,
    fontSize: 10.5,
  },
  toolMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toolPolicy: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyMcpBox: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 6,
  },
  emptyMcpTitle: {
    color: colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  emptyMcpSub: {
    color: colors.textSecondary,
    fontSize: 11.5,
    textAlign: 'center',
    lineHeight: 17,
  },
  listStack: {
    gap: 8,
  },
  listCard: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 11,
    gap: 6,
  },
  listCardActive: {
    borderColor: colors.cyanBright,
    backgroundColor: '#152233',
  },
  listCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  delIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    backgroundColor: colors.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pluginSkills: {
    color: colors.cyanBright,
    fontFamily: monoFont,
    fontSize: 10.5,
  },
  kindBadge: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  kindBadgeText: {
    color: colors.cyanBright,
    fontSize: 9.5,
    fontWeight: '700',
  },
});
