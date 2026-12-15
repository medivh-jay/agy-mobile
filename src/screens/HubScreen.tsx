import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  ChevronRight,
  Code2,
  Database,
  FolderKanban,
  Gauge,
  GitBranch,
  Globe,
  Plus,
  RefreshCw,
  Smartphone,
} from 'lucide-react-native';
import { CommandDock } from '../components/CommandDock';
import { TokenHeatmapCard } from '../components/TokenHeatmapCard';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';
import { QuotaBucket, WorkspaceProject } from '../types/acp';

function renderProjectIcon(icon: WorkspaceProject['icon'], active: boolean) {
  const color = active ? colors.cyanBright : colors.textSecondary;
  switch (icon) {
    case 'code':
      return <Code2 size={13} color={color} />;
    case 'globe':
      return <Globe size={13} color={color} />;
    case 'smartphone':
      return <Smartphone size={13} color={color} />;
    case 'database':
      return <Database size={13} color={color} />;
  }
}

function formatBucketLabel(bucket: QuotaBucket): string {
  const w = (bucket.window || bucket.name).toLowerCase();
  if (w.includes('5h') || w.includes('five')) return '5小时额度';
  if (w.includes('week')) return '每周额度';
  return bucket.name;
}

function formatResetShort(iso?: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const diffMs = d.getTime() - Date.now();
    if (diffMs <= 0) return '即将刷新';
    const totalMin = Math.floor(diffMs / 60000);
    const days = Math.floor(totalMin / 1440);
    const hours = Math.floor((totalMin % 1440) / 60);
    const mins = totalMin % 60;
    if (days > 0) return `${days}天${hours}时后刷新`;
    if (hours > 0) return `${hours}时${mins}分后刷新`;
    return `${mins}分后刷新`;
  } catch {
    return '';
  }
}

function quotaColor(fraction: number): string {
  if (fraction >= 0.45) return colors.emeraldGlow;
  if (fraction >= 0.18) return colors.amber;
  return colors.coral;
}

export const HubScreen: React.FC = () => {
  const {
    workspaces,
    activeWorkspaceId,
    activeWorkspace,
    dailyTokens,
    quotaGroups,
    isLoadingQuota,
    refreshQuota,
    selectWorkspace,
    openConversationSheet,
    openFolderPicker,
    connectionStatus,
    openCoderSheet,
    setAuxiliaryView,
  } = useAcp();

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* TOP MODULE: GitHub-style Daily Token Consumption Heatmap */}
        <TokenHeatmapCard
          dailyTokens={dailyTokens}
          connected={connectionStatus === 'connected'}
          onPressConnect={openCoderSheet}
        />

        {/* MIDDLE MODULE: Antigravity Remaining Quota */}
        <View style={styles.quotaCard}>
          <View style={styles.quotaHeader}>
            <View style={styles.sectionTitleRow}>
              <Gauge size={14} color={colors.emeraldGlow} />
              <Text style={styles.quotaTitle}>Antigravity 剩余额度</Text>
            </View>
            <TouchableOpacity
              style={styles.refreshBtn}
              activeOpacity={0.8}
              onPress={refreshQuota}
              disabled={isLoadingQuota}
            >
              {isLoadingQuota ? (
                <ActivityIndicator size="small" color={colors.cyanBright} />
              ) : (
                <RefreshCw size={12} color={colors.cyanBright} />
              )}
              <Text style={styles.refreshText}>刷新</Text>
            </TouchableOpacity>
          </View>

          {quotaGroups.length === 0 ? (
            <TouchableOpacity
              style={styles.quotaEmpty}
              activeOpacity={0.8}
              onPress={connectionStatus === 'connected' ? refreshQuota : openCoderSheet}
            >
              <Text style={styles.quotaEmptyText}>
                {connectionStatus === 'connected'
                  ? isLoadingQuota
                    ? '正在从 agy usage 拉取实时额度...'
                    : '点击刷新实时 Antigravity 剩余额度'
                  : '连接 Coder Workspace 后自动拉取 Antigravity 剩余额度'}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.quotaGroupsWrap}>
              {quotaGroups.map((group) => (
                <View key={group.name} style={styles.quotaGroupBlock}>
                  <Text style={styles.quotaGroupName} numberOfLines={1}>
                    {group.name}
                  </Text>
                  <View style={styles.bucketsRow}>
                    {group.buckets.map((b) => {
                      const pct = Math.round(b.remainingFraction * 100);
                      const barColor = quotaColor(b.remainingFraction);
                      const resetLabel = formatResetShort(b.resetTime);
                      return (
                        <View key={b.id} style={styles.bucketCol}>
                          <View style={styles.bucketTop}>
                            <Text style={styles.bucketLabel}>{formatBucketLabel(b)}</Text>
                            <Text style={[styles.bucketPct, { color: barColor }]}>{pct}%</Text>
                          </View>
                          <View style={styles.barTrack}>
                            <View
                              style={[
                                styles.barFill,
                                { width: `${Math.max(4, pct)}%`, backgroundColor: barColor },
                              ]}
                            />
                          </View>
                          {!!resetLabel && (
                            <Text style={styles.resetText} numberOfLines={1}>
                              {resetLabel}
                            </Text>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        <View style={styles.thumbZoneSpacer} />

        {/* BOTTOM THUMB ZONE: Compact 2-Column Project List + Create Project */}
        <View style={styles.projectsPanel}>
          <View style={styles.projectsHeader}>
            <View style={styles.sectionTitleRow}>
              <FolderKanban size={15} color={colors.cyanPill} />
              <Text style={styles.projectsTitle}>项目列表（{workspaces.length}）</Text>
            </View>

            <TouchableOpacity
              style={styles.newProjBtn}
              activeOpacity={0.85}
              onPress={openFolderPicker}
            >
              <Plus size={14} color={colors.textInverse} strokeWidth={2.8} />
              <Text style={styles.newProjBtnText}>新建项目</Text>
            </TouchableOpacity>
          </View>

          {workspaces.length === 0 ? (
            <TouchableOpacity
              style={styles.emptyProjBtn}
              activeOpacity={0.8}
              onPress={openCoderSheet}
            >
              <Text style={styles.emptyProjText}>前往 Coder 插件拉取项目列表 ›</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.projectList}>
              {workspaces.map((ws) => {
                const isActive = ws.id === activeWorkspaceId;
                return (
                  <TouchableOpacity
                    key={ws.id}
                    style={[styles.projectRow, isActive && styles.projectRowActive]}
                    activeOpacity={0.8}
                    onPress={() => {
                      selectWorkspace(ws.id);
                      openConversationSheet();
                    }}
                  >
                    {/* Column 1 (left-aligned): icon matching font size + project name */}
                    <View style={styles.projColLeft}>
                      {renderProjectIcon(ws.icon, isActive)}
                      <Text
                        style={[styles.projectName, isActive && styles.projectNameActive]}
                        numberOfLines={1}
                      >
                        {ws.name}
                      </Text>
                    </View>

                    {/* Column 2 (right-aligned): git branch + conversation count */}
                    <View style={styles.projColRight}>
                      <View style={styles.branchPill}>
                        <GitBranch size={11} color={colors.textMuted} />
                        <Text style={styles.branchText} numberOfLines={1}>
                          {ws.branch}
                        </Text>
                      </View>
                      <Text style={styles.convCountText}>
                        {ws.conversationCount ?? 0} 会话
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {activeWorkspace && (
            <TouchableOpacity
              style={styles.filesBar}
              activeOpacity={0.8}
              onPress={() => setAuxiliaryView('files')}
            >
              <GitBranch size={12} color={colors.textSecondary} />
              <Text style={styles.filesBarText} numberOfLines={1}>
                {activeWorkspace.cwd.replace(/^\/home\/[^/]+/, '~')} · {activeWorkspace.branch}
              </Text>
              <ChevronRight size={14} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      {/* Bottom Floating Command Chips + Hold F6 Voice */}
      <CommandDock showInput={false} showChips />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    gap: 11,
    flexGrow: 1,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  quotaCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 10,
  },
  quotaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  quotaTitle: {
    color: colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  refreshText: {
    color: colors.cyanBright,
    fontSize: 11,
    fontWeight: '600',
  },
  quotaEmpty: {
    backgroundColor: colors.cardSubtle,
    borderRadius: radii.md,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  quotaEmptyText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    textAlign: 'center',
  },
  quotaGroupsWrap: {
    gap: 10,
  },
  quotaGroupBlock: {
    gap: 6,
  },
  quotaGroupName: {
    color: colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  bucketsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  bucketCol: {
    flex: 1,
    backgroundColor: colors.bgElevated,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 9,
    paddingVertical: 7,
    gap: 5,
  },
  bucketTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bucketLabel: {
    color: colors.textSecondary,
    fontSize: 10.5,
    fontWeight: '600',
  },
  bucketPct: {
    fontFamily: monoFont,
    fontSize: 12,
    fontWeight: '800',
  },
  barTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
  resetText: {
    color: colors.textMuted,
    fontSize: 9.5,
  },
  thumbZoneSpacer: {
    flex: 1,
    minHeight: 6,
  },
  projectsPanel: {
    backgroundColor: '#121E2C',
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.24)',
    padding: spacing.md,
    gap: 9,
  },
  projectsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  projectsTitle: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  newProjBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.cyanPill,
    borderRadius: radii.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  newProjBtnText: {
    color: colors.textInverse,
    fontSize: 11.5,
    fontWeight: '800',
  },
  emptyProjBtn: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    alignItems: 'center',
  },
  emptyProjText: {
    color: colors.cyanBright,
    fontSize: 12.5,
    fontWeight: '700',
  },
  projectList: {
    gap: 6,
  },
  projectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#162436',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.14)',
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 10,
  },
  projectRowActive: {
    borderColor: colors.cyanPill,
    backgroundColor: '#1A2D42',
  },
  projColLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  projectName: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  projectNameActive: {
    color: colors.cyanBright,
  },
  projColRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  branchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    maxWidth: 96,
  },
  branchText: {
    color: colors.textMuted,
    fontFamily: monoFont,
    fontSize: 11,
  },
  convCountText: {
    color: colors.cyanBright,
    fontSize: 11,
    fontWeight: '700',
    minWidth: 42,
    textAlign: 'right',
  },
  filesBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(11, 15, 23, 0.45)',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  filesBarText: {
    color: colors.textSecondary,
    fontSize: 11,
    flex: 1,
  },
});
