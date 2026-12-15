import React, { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  Activity,
  Brain,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Cpu,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  Shield,
  ShieldCheck,
  Smartphone,
  Terminal,
  Type,
  Wrench,
  X,
} from 'lucide-react-native';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';
import { ChatFontScale, ConnectionMode, PermissionMode } from '../types/acp';

const MODES: { key: ConnectionMode; label: string }[] = [
  { key: 'websocket', label: 'WebSocket' },
  { key: 'ssh-tunnel', label: 'SSH 隧道' },
  { key: 'lan-bridge', label: '局域网桥接' },
];

type SettingsSubPage = 'root' | 'connection' | 'logs' | 'ops';

export const SettingsScreen: React.FC = () => {
  const {
    connectionMode,
    connectionStatus,
    latencyMs,
    endpoint,
    activeModel,
    thinkingEffort,
    modelFamilies,
    openModelSheet,
    hapticsEnabled,
    setHapticsEnabled,
    showThinking,
    setShowThinking,
    chatFontScale,
    setChatFontScale,
    clearLocalPreferences,
    permissionMode,
    setPermissionMode,
    activeWorkspace,
    acpLaunchOptions,
    updateAcpLaunchOptions,
    runAgyMaintenance,
    updateConnection,
    reconnect,
    protocolLogs,
    connectionError,
    serverInfo,
    authRequired,
    authenticateAcp,
    coderConfig,
    coderWorkspaces,
    openCoderSheet,
  } = useAcp();

  const [subPage, setSubPage] = useState<SettingsSubPage>('root');
  const [draftMode, setDraftMode] = useState<ConnectionMode>(
    connectionMode === 'coder-pty' ? 'websocket' : connectionMode,
  );
  const [draftEndpoint, setDraftEndpoint] = useState(endpoint);
  const [draftToken, setDraftToken] = useState('');
  const [draftAgent, setDraftAgent] = useState(acpLaunchOptions.agent);
  const [draftExtraDir, setDraftExtraDir] = useState('');
  const [opsOutput, setOpsOutput] = useState('');
  const [opsRunning, setOpsRunning] = useState(false);

  const execOps = async (action: 'update' | 'rc-status' | 'rc-start' | 'rc-stop' | 'logout') => {
    setOpsRunning(true);
    try {
      const out = await runAgyMaintenance(action);
      setOpsOutput(out);
    } finally {
      setOpsRunning(false);
    }
  };

  // Sub-page 1: Connection Settings (Coder Plugin + Direct WebSocket/SSH/LAN)
  if (subPage === 'connection') {
    return (
      <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity style={styles.backBar} activeOpacity={0.75} onPress={() => setSubPage('root')}>
          <ChevronLeft size={18} color={colors.cyanBright} />
          <Text style={styles.backText}>返回设置</Text>
          <Text style={styles.subPageTitle}>连接配置</Text>
        </TouchableOpacity>

        {/* Coder Workspace Connector Plugin */}
        <TouchableOpacity style={styles.pluginCard} activeOpacity={0.82} onPress={openCoderSheet}>
          <View style={styles.pluginIcon}>
            <Cloud size={18} color={colors.cyanBright} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.pluginTitleRow}>
              <Text style={styles.cardTitle}>Coder Workspace 连接器</Text>
              <View style={[styles.pluginBadge, coderConfig.enabled ? styles.badgeOn : styles.badgeOff]}>
                <Text
                  style={[
                    styles.pluginBadgeText,
                    { color: coderConfig.enabled ? colors.emeraldGlow : colors.textMuted },
                  ]}
                >
                  {coderConfig.enabled ? '已启用' : '未启用'}
                </Text>
              </View>
            </View>
            <Text style={styles.subText} numberOfLines={1}>
              {coderConfig.enabled && coderConfig.serverUrl
                ? `${coderConfig.serverUrl} · ${coderWorkspaces.length} 个 Workspace`
                : '配置 Coder 地址与 Token，自动扫描 agy 并一键启动 ACP'}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </TouchableOpacity>

        {/* Manual WebSocket / SSH Tunnel / LAN Bridge */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Server size={16} color={colors.cyanBright} />
            <Text style={styles.cardTitle}>直连 agy acp 桥接服务</Text>
          </View>

          <View style={styles.modeGrid}>
            {MODES.map((m) => {
              const active = draftMode === m.key;
              return (
                <TouchableOpacity
                  key={m.key}
                  style={[styles.modePill, active && styles.modePillActive]}
                  onPress={() => setDraftMode(m.key)}
                >
                  <Text style={[styles.modeText, active && styles.modeTextActive]}>{m.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>ACP 服务端地址（JSON-RPC 2.0 / SSE）</Text>
          <TextInput
            style={styles.input}
            value={draftEndpoint}
            onChangeText={setDraftEndpoint}
            placeholder="ws://127.0.0.1:4242/acp"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
          />

          <Text style={styles.label}>鉴权令牌（可选）</Text>
          <TextInput
            style={styles.input}
            value={draftToken}
            onChangeText={setDraftToken}
            placeholder="agy_live_••••••••"
            placeholderTextColor={colors.textMuted}
            secureTextEntry
            autoCapitalize="none"
          />

          <View style={styles.btnRow}>
            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.85}
              onPress={() => updateConnection(draftMode, draftEndpoint, draftToken || undefined)}
            >
              <Text style={styles.primaryBtnText}>立即连接</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryBtn} activeOpacity={0.8} onPress={reconnect}>
              <RefreshCw size={14} color={colors.textPrimary} />
              <Text style={styles.secondaryBtnText}>重新连接</Text>
            </TouchableOpacity>
          </View>

          {connectionError && <Text style={styles.errorText}>{connectionError}</Text>}
          {serverInfo && (
            <Text style={styles.serverMeta}>
              已识别服务端：{serverInfo.name} v{serverInfo.version}（ACP v{serverInfo.protocolVersion}）
            </Text>
          )}
          {authRequired && serverInfo && serverInfo.authMethods.length > 0 && (
            <View style={styles.authBox}>
              <Text style={styles.label}>需要 ACP 认证</Text>
              {serverInfo.authMethods.map((m) => (
                <TouchableOpacity
                  key={m.id}
                  style={styles.authBtn}
                  onPress={() => authenticateAcp(m.id)}
                >
                  <Text style={styles.authBtnText}>
                    {m.name} ({m.id})
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    );
  }

  // Sub-page 2: JSON-RPC Protocol Logs
  if (subPage === 'logs') {
    return (
      <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity style={styles.backBar} activeOpacity={0.75} onPress={() => setSubPage('root')}>
          <ChevronLeft size={18} color={colors.cyanBright} />
          <Text style={styles.backText}>返回设置</Text>
          <Text style={styles.subPageTitle}>协议帧日志（{protocolLogs.length}）</Text>
        </TouchableOpacity>

        <View style={styles.logBox}>
          {protocolLogs.length === 0 ? (
            <Text style={styles.subText}>暂无协议帧日志</Text>
          ) : (
            protocolLogs.slice(0, 30).map((entry) => (
              <Text key={entry.id} style={styles.logLine} numberOfLines={3}>
                <Text style={{ color: entry.direction === 'out' ? colors.cyanBright : colors.emeraldGlow }}>
                  {entry.direction === 'out' ? '→' : '←'} {entry.timestamp} {entry.method}
                </Text>{' '}
                {entry.payload}
              </Text>
            ))
          )}
        </View>
      </ScrollView>
    );
  }

  // Sub-page 3: ACP Launch Options (--sandbox, --add-dir, --agent) & Remote CLI Maintenance
  if (subPage === 'ops') {
    return (
      <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity style={styles.backBar} activeOpacity={0.75} onPress={() => setSubPage('root')}>
          <ChevronLeft size={18} color={colors.cyanBright} />
          <Text style={styles.backText}>返回设置</Text>
          <Text style={styles.subPageTitle}>启动参数与远端运维</Text>
        </TouchableOpacity>

        {/* ACP Launch Flags */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Shield size={16} color={colors.cyanBright} />
            <Text style={styles.cardTitle}>ACP 高级启动项</Text>
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>沙箱限制模式 (--sandbox)</Text>
              <Text style={styles.subText}>限制终端越权访问与高危操作</Text>
            </View>
            <Switch
              value={acpLaunchOptions.sandbox}
              onValueChange={(v) => updateAcpLaunchOptions({ sandbox: v })}
              trackColor={{ false: '#263145', true: colors.emerald }}
              thumbColor="#F8FAFC"
            />
          </View>

          <Text style={styles.label}>指定子代理 (--agent，留空使用默认)</Text>
          <TextInput
            style={styles.input}
            value={draftAgent}
            onChangeText={setDraftAgent}
            placeholder="例如：research / default"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
          />

          <Text style={styles.label}>附加多工作区目录 (--add-dir)</Text>
          {acpLaunchOptions.extraDirs.map((dir) => (
            <View key={dir} style={styles.dirChipRow}>
              <Text style={styles.dirChipText} numberOfLines={1}>
                {dir}
              </Text>
              <TouchableOpacity
                onPress={() =>
                  updateAcpLaunchOptions({
                    extraDirs: acpLaunchOptions.extraDirs.filter((d) => d !== dir),
                  })
                }
              >
                <X size={14} color={colors.coral} />
              </TouchableOpacity>
            </View>
          ))}
          <View style={styles.btnRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={draftExtraDir}
              onChangeText={setDraftExtraDir}
              placeholder="/home/coder/projects/other-repo"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
            />
            <TouchableOpacity
              style={styles.addDirBtn}
              onPress={() => {
                if (!draftExtraDir.trim()) return;
                updateAcpLaunchOptions({
                  extraDirs: [...acpLaunchOptions.extraDirs, draftExtraDir.trim()],
                });
                setDraftExtraDir('');
              }}
            >
              <Plus size={16} color={colors.textInverse} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => updateAcpLaunchOptions({ agent: draftAgent.trim() })}
          >
            <Text style={styles.primaryBtnText}>应用并重启 ACP 会话</Text>
          </TouchableOpacity>
        </View>

        {/* Remote CLI Maintenance */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Wrench size={16} color={colors.emeraldGlow} />
            <Text style={styles.cardTitle}>远端 agy CLI 运维</Text>
          </View>

          <View style={styles.opsGrid}>
            <TouchableOpacity
              style={styles.opsBtn}
              disabled={opsRunning}
              onPress={() => execOps('update')}
            >
              <Text style={styles.opsBtnText}>升级 agy CLI</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.opsBtn}
              disabled={opsRunning}
              onPress={() => execOps('rc-status')}
            >
              <Text style={styles.opsBtnText}>Remote Control 状态</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.opsBtn}
              disabled={opsRunning}
              onPress={() => execOps('rc-start')}
            >
              <Text style={styles.opsBtnText}>启动 Remote Control</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.opsBtn}
              disabled={opsRunning}
              onPress={() => execOps('rc-stop')}
            >
              <Text style={styles.opsBtnText}>停止 Remote Control</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.opsBtn, { borderColor: 'rgba(248, 113, 113, 0.4)' }]}
              disabled={opsRunning}
              onPress={() => execOps('logout')}
            >
              <Text style={[styles.opsBtnText, { color: colors.coral }]}>退出远端账号</Text>
            </TouchableOpacity>
          </View>

          {!!opsOutput && (
            <View style={styles.logBox}>
              <Text style={styles.logLine} selectable>
                {opsOutput}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    );
  }

  // Root Settings Menu (Status Summary Card + Grouped Sections + Version Footer)
  const connSummary =
    connectionStatus === 'connected'
      ? connectionMode === 'coder-pty'
        ? '已连接 · Coder PTY'
        : `已连接 · ${connectionMode.toUpperCase()}`
      : '未连接 · 点击配置';

  const permLabels: Record<PermissionMode, string> = {
    strict: '严格审批',
    'accept-edits': '自动编辑',
    auto: 'Auto 自动',
    bypass: 'Bypass 跳过',
  };

  const cyclePermission = () => {
    const order: PermissionMode[] = ['strict', 'accept-edits', 'auto', 'bypass'];
    setPermissionMode(order[(order.indexOf(permissionMode) + 1) % order.length]);
  };

  const fontOptions: { key: ChatFontScale; label: string }[] = [
    { key: 'compact', label: '紧凑' },
    { key: 'normal', label: '标准' },
    { key: 'large', label: '偏大' },
  ];

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Top Environment & Connection Overview Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.heroTitleRow}>
            <View
              style={[
                styles.heroDot,
                { backgroundColor: connectionStatus === 'connected' ? colors.emerald : colors.textMuted },
              ]}
            />
            <Text style={styles.heroTitle} numberOfLines={1}>
              {activeWorkspace?.name || 'Antigravity ACP'}
            </Text>
            {connectionStatus === 'connected' && latencyMs > 0 && (
              <View style={styles.latencyPill}>
                <Activity size={10} color={colors.emeraldGlow} />
                <Text style={styles.latencyText}>{latencyMs}ms</Text>
              </View>
            )}
          </View>

          <TouchableOpacity style={styles.heroReconnectBtn} activeOpacity={0.8} onPress={reconnect}>
            <RefreshCw size={12} color={colors.cyanBright} />
            <Text style={styles.heroReconnectText}>重连同步</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.heroMetaRow}>
          <Text style={styles.heroMetaText} numberOfLines={1}>
            {serverInfo
              ? `${serverInfo.name} v${serverInfo.version} · ACP v${serverInfo.protocolVersion}`
              : connSummary}
          </Text>
          <View
            style={[
              styles.heroPermBadge,
              permissionMode === 'bypass' && { backgroundColor: colors.amberDim },
              permissionMode === 'auto' && { backgroundColor: colors.emeraldDim },
            ]}
          >
            <Text
              style={[
                styles.heroPermText,
                permissionMode === 'bypass' && { color: colors.amber },
                permissionMode === 'auto' && { color: colors.emeraldGlow },
              ]}
            >
              {permLabels[permissionMode]}
            </Text>
          </View>
        </View>
      </View>

      {/* SECTION 1: 连接与推理 */}
      <Text style={styles.sectionLabel}>连接与推理</Text>
      <View style={styles.groupCard}>
        <TouchableOpacity style={styles.groupRow} activeOpacity={0.78} onPress={() => setSubPage('connection')}>
          <View style={[styles.rowIcon, { backgroundColor: colors.blueDim }]}>
            <Server size={15} color={colors.cyanBright} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>连接配置</Text>
            <Text style={styles.rowSub} numberOfLines={1}>
              {connSummary}（切后台自动探活重连）
            </Text>
          </View>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: connectionStatus === 'connected' ? colors.emerald : colors.textMuted },
            ]}
          />
          <ChevronRight size={16} color={colors.textMuted} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity style={styles.groupRow} activeOpacity={0.78} onPress={openModelSheet}>
          <View style={[styles.rowIcon, { backgroundColor: colors.emeraldDim }]}>
            <Cpu size={15} color={colors.emeraldGlow} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>模型与思考级别</Text>
            <Text style={styles.rowSub} numberOfLines={1}>
              {activeModel} · {thinkingEffort.toUpperCase()}
              {modelFamilies.length > 0 ? `（共 ${modelFamilies.length} 组）` : ''}
            </Text>
          </View>
          <ChevronRight size={16} color={colors.textMuted} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity style={styles.groupRow} activeOpacity={0.78} onPress={cyclePermission}>
          <View style={[styles.rowIcon, { backgroundColor: colors.amberDim }]}>
            <ShieldCheck size={15} color={permissionMode === 'bypass' ? colors.amber : colors.emeraldGlow} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>权限与执行模式</Text>
            <Text style={styles.rowSub}>点击快速切换（严格 / 自动编辑 / Auto / Bypass）</Text>
          </View>
          <Text
            style={[
              styles.rowRightVal,
              permissionMode === 'bypass' && { color: colors.amber },
              permissionMode === 'auto' && { color: colors.emeraldGlow },
            ]}
          >
            {permLabels[permissionMode]}
          </Text>
        </TouchableOpacity>
      </View>

      {/* SECTION 2: 对话与交互 */}
      <Text style={styles.sectionLabel}>对话与交互</Text>
      <View style={styles.groupCard}>
        <View style={styles.groupRow}>
          <View style={[styles.rowIcon, { backgroundColor: colors.purpleDim }]}>
            <Brain size={15} color={colors.purple} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>展示思考过程</Text>
            <Text style={styles.rowSub}>在任务流中显示可折叠的 Thinking 思维链</Text>
          </View>
          <Switch
            value={showThinking}
            onValueChange={setShowThinking}
            trackColor={{ false: '#263145', true: colors.emerald }}
            thumbColor="#F8FAFC"
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.groupRow}>
          <View style={[styles.rowIcon, { backgroundColor: colors.amberDim }]}>
            <Smartphone size={15} color={colors.amber} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>触觉震动反馈</Text>
            <Text style={styles.rowSub}>审批操作与长按语音录音时震动提示</Text>
          </View>
          <Switch
            value={hapticsEnabled}
            onValueChange={setHapticsEnabled}
            trackColor={{ false: '#263145', true: colors.emerald }}
            thumbColor="#F8FAFC"
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.groupRow}>
          <View style={[styles.rowIcon, { backgroundColor: colors.blueDim }]}>
            <Type size={15} color={colors.cyanBright} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>对话字号</Text>
            <Text style={styles.rowSub}>实时调整 Markdown 与代码块字号</Text>
          </View>
          <View style={styles.fontSeg}>
            {fontOptions.map((opt) => {
              const active = chatFontScale === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.fontPill, active && styles.fontPillActive]}
                  onPress={() => setChatFontScale(opt.key)}
                >
                  <Text style={[styles.fontPillText, active && styles.fontPillTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      {/* SECTION 3: 高级与诊断 */}
      <Text style={styles.sectionLabel}>高级与诊断</Text>
      <View style={styles.groupCard}>
        <TouchableOpacity style={styles.groupRow} activeOpacity={0.78} onPress={() => setSubPage('ops')}>
          <View style={[styles.rowIcon, { backgroundColor: colors.blueDim }]}>
            <Wrench size={15} color={colors.cyanBright} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>启动参数与远端运维</Text>
            <Text style={styles.rowSub} numberOfLines={1}>
              {acpLaunchOptions.sandbox ? 'Sandbox 已开启 · ' : ''}
              {acpLaunchOptions.extraDirs.length > 0
                ? `附加 ${acpLaunchOptions.extraDirs.length} 目录 · `
                : ''}
              agy update / Remote Control
            </Text>
          </View>
          <ChevronRight size={16} color={colors.textMuted} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity style={styles.groupRow} activeOpacity={0.78} onPress={() => setSubPage('logs')}>
          <View style={[styles.rowIcon, { backgroundColor: colors.purpleDim }]}>
            <Terminal size={15} color={colors.purple} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>JSON-RPC 协议帧日志</Text>
            <Text style={styles.rowSub}>已记录 {protocolLogs.length} 条实时通信帧</Text>
          </View>
          <ChevronRight size={16} color={colors.textMuted} />
        </TouchableOpacity>

        <View style={styles.divider} />

        <TouchableOpacity style={styles.groupRow} activeOpacity={0.78} onPress={clearLocalPreferences}>
          <View style={[styles.rowIcon, { backgroundColor: 'rgba(248, 113, 113, 0.14)' }]}>
            <RotateCcw size={15} color={colors.coral} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>重置本地偏好缓存</Text>
            <Text style={styles.rowSub}>重置字号、思考开关与日志缓存（保留连接凭证）</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Subtle Footer */}
      <View style={styles.footerInfo}>
        <Text style={styles.footerBrand}>Antigravity ACP Mobile · v1.0.0</Text>
        <Text style={styles.footerMeta}>
          {activeWorkspace?.agyVersion
            ? `远端 CLI ${activeWorkspace.agyVersion} · Agent Client Protocol v1`
            : 'Agent Client Protocol v1 · Thumb-First Workbench'}
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: 11,
  },
  backBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
  },
  backText: {
    color: colors.cyanBright,
    fontSize: 13.5,
    fontWeight: '700',
  },
  subPageTitle: {
    color: colors.textMuted,
    fontSize: 12,
    marginLeft: 'auto',
    fontWeight: '600',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  heroCard: {
    backgroundColor: '#132033',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    padding: 13,
    gap: 9,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  heroDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  heroTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '800',
    flexShrink: 1,
  },
  latencyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.emeraldDim,
    borderRadius: radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  latencyText: {
    color: colors.emeraldGlow,
    fontFamily: monoFont,
    fontSize: 10,
    fontWeight: '700',
  },
  heroReconnectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderBlue,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  heroReconnectText: {
    color: colors.cyanBright,
    fontSize: 11,
    fontWeight: '700',
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroMetaText: {
    color: colors.textSecondary,
    fontFamily: monoFont,
    fontSize: 11,
    flex: 1,
  },
  heroPermBadge: {
    backgroundColor: colors.bgElevated,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  heroPermText: {
    color: colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: -4,
    paddingHorizontal: 4,
  },
  groupCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: 53,
  },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: {
    color: colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  rowSub: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 1.5,
  },
  rowRightVal: {
    color: colors.cyanBright,
    fontSize: 11.5,
    fontWeight: '700',
  },
  fontSeg: {
    flexDirection: 'row',
    backgroundColor: colors.bgElevated,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 2,
    gap: 2,
  },
  fontPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 5,
  },
  fontPillActive: {
    backgroundColor: colors.blueDim,
  },
  fontPillText: {
    color: colors.textMuted,
    fontSize: 10.5,
    fontWeight: '700',
  },
  fontPillTextActive: {
    color: colors.cyanBright,
  },
  footerInfo: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 3,
  },
  footerBrand: {
    color: colors.textMuted,
    fontSize: 11.5,
    fontWeight: '700',
  },
  footerMeta: {
    color: 'rgba(148, 163, 184, 0.55)',
    fontFamily: monoFont,
    fontSize: 10,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: 10,
  },
  pluginCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#132234',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    padding: spacing.lg,
  },
  pluginIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.blueDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pluginTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pluginBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  badgeOn: {
    backgroundColor: colors.emeraldDim,
  },
  badgeOff: {
    backgroundColor: 'rgba(100, 116, 139, 0.2)',
  },
  pluginBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dirChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bgElevated,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
  },
  dirChipText: {
    color: colors.cyanBright,
    fontFamily: monoFont,
    fontSize: 11.5,
    flex: 1,
  },
  addDirBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.cyanPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  opsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  opsBtn: {
    width: '48%',
    backgroundColor: colors.bgElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  opsBtnText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  cardTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  subText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    marginTop: 2,
  },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modePill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modePillActive: {
    backgroundColor: colors.blueDim,
    borderColor: colors.borderBlue,
  },
  modeText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  modeTextActive: {
    color: colors.cyanBright,
  },
  label: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginTop: 2,
  },
  input: {
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    fontFamily: monoFont,
    fontSize: 12,
    paddingHorizontal: 12,
    height: 40,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  primaryBtn: {
    flex: 1,
    backgroundColor: colors.cyanPill,
    borderRadius: radii.md,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: colors.textInverse,
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  secondaryBtnText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  errorText: {
    color: colors.coral,
    fontSize: 12,
    lineHeight: 17,
  },
  serverMeta: {
    color: colors.emeraldGlow,
    fontSize: 11,
    fontWeight: '600',
  },
  authBox: {
    gap: 8,
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  authBtn: {
    backgroundColor: colors.blueDim,
    borderWidth: 1,
    borderColor: colors.borderBlue,
    borderRadius: radii.md,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  authBtnText: {
    color: colors.cyanBright,
    fontSize: 12,
    fontWeight: '700',
  },
  logBox: {
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 7,
  },
  logLine: {
    color: colors.textSecondary,
    fontFamily: monoFont,
    fontSize: 10.5,
    lineHeight: 16,
  },
});
