import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import {
  CheckCircle2,
  Cloud,
  KeyRound,
  Play,
  Radar,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react-native';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';

export const CoderPluginSheet: React.FC = () => {
  const {
    isCoderSheetOpen,
    closeCoderSheet,
    coderConfig,
    coderWorkspaces,
    isCoderLoading,
    saveCoderConfig,
    loginCoderAccount,
    refreshCoderWorkspaces,
    startCoderWorkspaceAction,
    connectCoderWorkspace,
  } = useAcp();

  const sheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['78%', '94%'], []);

  const [authTab, setAuthTab] = useState<'token' | 'password'>('token');
  const [serverUrl, setServerUrl] = useState(coderConfig.serverUrl);
  const [sessionToken, setSessionToken] = useState(coderConfig.sessionToken);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    setServerUrl(coderConfig.serverUrl);
    setSessionToken(coderConfig.sessionToken);
  }, [coderConfig.serverUrl, coderConfig.sessionToken]);

  useEffect(() => {
    if (isCoderSheetOpen) {
      sheetRef.current?.snapToIndex(0);
    } else {
      sheetRef.current?.close();
    }
  }, [isCoderSheetOpen]);

  if (!isCoderSheetOpen) return null;

  return (
    <BottomSheet
      ref={sheetRef}
      index={0}
      snapPoints={snapPoints}
      enablePanDownToClose
      onClose={closeCoderSheet}
      backgroundStyle={styles.sheetBg}
      handleIndicatorStyle={styles.handle}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.65} />
      )}
    >
      <BottomSheetScrollView contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.iconBadge}>
              <Cloud size={18} color={colors.cyanBright} />
            </View>
            <View>
              <Text style={styles.title}>Coder 连接插件</Text>
              <Text style={styles.subtitle}>自动发现 Workspace · 扫描 agy · 一键启动 ACP</Text>
            </View>
          </View>
          <TouchableOpacity onPress={closeCoderSheet} style={styles.closeBtn}>
            <X size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Enable Plugin Switch */}
        <View style={styles.switchCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>启用 Coder Workspace 连接器</Text>
            <Text style={styles.switchSub}>凭证加密保存在本机，走 Coder 控制面 PTY 隧道</Text>
          </View>
          <Switch
            value={coderConfig.enabled}
            onValueChange={(v) => saveCoderConfig({ enabled: v })}
            trackColor={{ false: '#263145', true: colors.emerald }}
            thumbColor="#F8FAFC"
          />
        </View>

        {/* Server URL */}
        <Text style={styles.label}>CODER 服务器地址</Text>
        <TextInput
          style={styles.input}
          value={serverUrl}
          onChangeText={setServerUrl}
          placeholder="https://coder.example.com"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
        />

        {/* Auth Method Switch */}
        <View style={styles.segmentWrap}>
          <TouchableOpacity
            style={[styles.segmentBtn, authTab === 'token' && styles.segmentBtnActive]}
            onPress={() => setAuthTab('token')}
          >
            <Text style={[styles.segmentText, authTab === 'token' && styles.segmentTextActive]}>
              Session Token
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, authTab === 'password' && styles.segmentBtnActive]}
            onPress={() => setAuthTab('password')}
          >
            <Text style={[styles.segmentText, authTab === 'password' && styles.segmentTextActive]}>
              邮箱密码登录
            </Text>
          </TouchableOpacity>
        </View>

        {authTab === 'token' ? (
          <>
            <Text style={styles.label}>CODER SESSION TOKEN（执行 coder tokens create 获取）</Text>
            <TextInput
              style={styles.input}
              value={sessionToken}
              onChangeText={setSessionToken}
              placeholder="粘贴 Coder Session Token"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.85}
              disabled={isCoderLoading}
              onPress={() =>
                saveCoderConfig({
                  enabled: true,
                  serverUrl,
                  sessionToken,
                })
              }
            >
              {isCoderLoading ? (
                <ActivityIndicator size="small" color={colors.textInverse} />
              ) : (
                <>
                  <KeyRound size={15} color={colors.textInverse} />
                  <Text style={styles.primaryBtnText}>保存配置并拉取 Workspaces</Text>
                </>
              )}
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.label}>CODER 邮箱</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="dev@company.com"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <Text style={styles.label}>密码</Text>
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="输入登录密码"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              autoCapitalize="none"
            />
            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.85}
              disabled={isCoderLoading}
              onPress={() => loginCoderAccount(serverUrl, email, password)}
            >
              {isCoderLoading ? (
                <ActivityIndicator size="small" color={colors.textInverse} />
              ) : (
                <Text style={styles.primaryBtnText}>登录并自动换取 Token</Text>
              )}
            </TouchableOpacity>
          </>
        )}

        {/* Workspace List */}
        <View style={styles.listHeader}>
          <Text style={styles.label}>MY CODER WORKSPACES（{coderWorkspaces.length}）</Text>
          <TouchableOpacity
            style={styles.refreshBtn}
            onPress={() => refreshCoderWorkspaces()}
            disabled={isCoderLoading}
          >
            <RefreshCw size={12} color={colors.cyanBright} />
            <Text style={styles.refreshText}>刷新</Text>
          </TouchableOpacity>
        </View>

        {coderWorkspaces.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              配置 Coder 地址与 Token 后，此处将列出你的所有 Workspace；点击即可扫描 agy 并自动拉起 ACP。
            </Text>
          </View>
        ) : (
          coderWorkspaces.map((ws) => {
            const running = ws.buildStatus === 'running';
            return (
              <View key={ws.id} style={styles.wsCard}>
                <View style={styles.wsTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.wsName}>{ws.name}</Text>
                    <Text style={styles.wsMeta}>
                      模板：{ws.templateName} · Agent：{ws.agentName ?? 'main'}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusPill,
                      running ? styles.pillEmerald : styles.pillMuted,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        { color: running ? colors.emeraldGlow : colors.textMuted },
                      ]}
                    >
                      {running ? '运行中' : ws.buildStatus}
                    </Text>
                  </View>
                </View>

                {ws.probe && (
                  <View style={styles.probeRow}>
                    {ws.probe.found ? (
                      <>
                        <CheckCircle2 size={13} color={colors.emeraldGlow} />
                        <Text style={styles.probeOk}>
                          已发现 agy {ws.probe.agyVersion ?? ''} · {ws.probe.branch || 'workspace'}
                        </Text>
                      </>
                    ) : (
                      <>
                        <XCircle size={13} color={colors.coral} />
                        <Text style={styles.probeErr} numberOfLines={2}>
                          未检测到 agy CLI{ws.probe.error ? `（${ws.probe.error}）` : ''}
                        </Text>
                      </>
                    )}
                  </View>
                )}

                <View style={styles.wsActions}>
                  {running ? (
                    <TouchableOpacity
                      style={styles.connectBtn}
                      activeOpacity={0.85}
                      disabled={ws.scanning}
                      onPress={() => connectCoderWorkspace(ws)}
                    >
                      {ws.scanning ? (
                        <ActivityIndicator size="small" color={colors.textInverse} />
                      ) : (
                        <>
                          <Radar size={14} color={colors.textInverse} />
                          <Text style={styles.connectBtnText}>扫描 agy 并自动连接 ACP</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={styles.startBtn}
                      activeOpacity={0.85}
                      onPress={() => startCoderWorkspaceAction(ws.id)}
                    >
                      <Play size={14} color={colors.cyanBright} />
                      <Text style={styles.startBtnText}>启动 Workspace</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            );
          })
        )}
      </BottomSheetScrollView>
    </BottomSheet>
  );
};

const styles = StyleSheet.create({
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
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 36,
    gap: 11,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.blueDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 10,
  },
  switchTitle: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  switchSub: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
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
    height: 42,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: colors.bgDeep,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.cardHover,
  },
  segmentText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: colors.cyanBright,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.cyanPill,
    borderRadius: radii.md,
    paddingVertical: 12,
    marginTop: 2,
  },
  primaryBtnText: {
    color: colors.textInverse,
    fontSize: 13,
    fontWeight: '800',
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  refreshText: {
    color: colors.cyanBright,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyBox: {
    backgroundColor: colors.cardSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  wsCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 8,
  },
  wsTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wsName: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  wsMeta: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  pillEmerald: {
    backgroundColor: colors.emeraldDim,
  },
  pillMuted: {
    backgroundColor: 'rgba(100, 116, 139, 0.18)',
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  probeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  probeOk: {
    color: colors.emeraldGlow,
    fontSize: 11,
    fontWeight: '600',
  },
  probeErr: {
    color: colors.coral,
    fontSize: 11,
    fontWeight: '600',
  },
  wsActions: {
    flexDirection: 'row',
  },
  connectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.emerald,
    borderRadius: radii.md,
    paddingVertical: 10,
  },
  connectBtnText: {
    color: colors.textInverse,
    fontSize: 12,
    fontWeight: '800',
  },
  startBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderBlue,
    borderRadius: radii.md,
    paddingVertical: 10,
  },
  startBtnText: {
    color: colors.cyanBright,
    fontSize: 12,
    fontWeight: '700',
  },
});
