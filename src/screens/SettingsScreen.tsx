import React, { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  Brain,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Cpu,
  Plus,
  RefreshCw,
  Server,
  Shield,
  Smartphone,
  Terminal,
  Wrench,
  X,
} from 'lucide-react-native';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';
import { ConnectionMode } from '../types/acp';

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
    endpoint,
    activeModel,
    thinkingEffort,
    modelFamilies,
    openModelSheet,
    hapticsEnabled,
    setHapticsEnabled,
    showThinking,
    setShowThinking,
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

  // Root Settings Menu (Clean top-level list)
  const connSummary =
    connectionStatus === 'connected'
      ? connectionMode === 'coder-pty'
        ? `已连接 · Coder PTY（自动断线重连已开启）`
        : `已连接 · ${connectionMode.toUpperCase()}`
      : '未连接 · 点击配置 Coder 或桥接地址';

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {/* Entry 1: Connection Settings (2nd-level page) */}
      <TouchableOpacity style={styles.menuRow} activeOpacity={0.82} onPress={() => setSubPage('connection')}>
        <View style={[styles.menuIcon, { backgroundColor: colors.blueDim }]}>
          <Server size={17} color={colors.cyanBright} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>连接配置</Text>
          <Text style={styles.subText} numberOfLines={1}>
            {connSummary}
          </Text>
        </View>
        <View
          style={[
            styles.statusDot,
            { backgroundColor: connectionStatus === 'connected' ? colors.emerald : colors.textMuted },
          ]}
        />
        <ChevronRight size={18} color={colors.textMuted} />
      </TouchableOpacity>

      {/* Entry 2: Model & Thinking Effort */}
      <TouchableOpacity style={styles.menuRow} activeOpacity={0.82} onPress={openModelSheet}>
        <View style={[styles.menuIcon, { backgroundColor: colors.emeraldDim }]}>
          <Cpu size={17} color={colors.emeraldGlow} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>模型与思考级别</Text>
          <Text style={styles.subText} numberOfLines={1}>
            {activeModel} · {thinkingEffort.toUpperCase()}
            {modelFamilies.length > 0 ? `（共 ${modelFamilies.length} 组）` : ''}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.textMuted} />
      </TouchableOpacity>

      {/* Entry 3: Show Thinking Process */}
      <View style={styles.menuRow}>
        <View style={[styles.menuIcon, { backgroundColor: colors.purpleDim }]}>
          <Brain size={17} color={colors.purple} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>展示思考过程</Text>
          <Text style={styles.subText}>在对话任务流中显示可折叠的 Thinking 思维链</Text>
        </View>
        <Switch
          value={showThinking}
          onValueChange={setShowThinking}
          trackColor={{ false: '#263145', true: colors.emerald }}
          thumbColor="#F8FAFC"
        />
      </View>

      {/* Entry 4: Haptics */}
      <View style={styles.menuRow}>
        <View style={[styles.menuIcon, { backgroundColor: colors.amberDim }]}>
          <Smartphone size={17} color={colors.amber} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>触觉震动反馈</Text>
          <Text style={styles.subText}>在滑动审批与长按语音输入时震动提示</Text>
        </View>
        <Switch
          value={hapticsEnabled}
          onValueChange={setHapticsEnabled}
          trackColor={{ false: '#263145', true: colors.emerald }}
          thumbColor="#F8FAFC"
        />
      </View>

      {/* Entry 5: ACP Launch Flags & CLI Ops (2nd-level page) */}
      <TouchableOpacity style={styles.menuRow} activeOpacity={0.82} onPress={() => setSubPage('ops')}>
        <View style={[styles.menuIcon, { backgroundColor: colors.blueDim }]}>
          <Wrench size={17} color={colors.cyanBright} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>启动参数与远端运维</Text>
          <Text style={styles.subText} numberOfLines={1}>
            {acpLaunchOptions.sandbox ? 'Sandbox 已开启 · ' : ''}
            {acpLaunchOptions.extraDirs.length > 0
              ? `附加 ${acpLaunchOptions.extraDirs.length} 目录 · `
              : ''}
            agy update / Remote Control
          </Text>
        </View>
        <ChevronRight size={18} color={colors.textMuted} />
      </TouchableOpacity>

      {/* Entry 6: Protocol Inspector (2nd-level page) */}
      <TouchableOpacity style={styles.menuRow} activeOpacity={0.82} onPress={() => setSubPage('logs')}>
        <View style={[styles.menuIcon, { backgroundColor: colors.purpleDim }]}>
          <Terminal size={17} color={colors.purple} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>JSON-RPC 协议帧日志</Text>
          <Text style={styles.subText}>已记录 {protocolLogs.length} 条实时通信帧</Text>
        </View>
        <ChevronRight size={18} color={colors.textMuted} />
      </TouchableOpacity>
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
