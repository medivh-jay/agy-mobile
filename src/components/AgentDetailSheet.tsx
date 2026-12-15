import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import {
  Bot,
  CheckCircle2,
  Circle,
  FileText,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react-native';
import { ROLE_LABELS } from '../services/presets';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';

export const AgentDetailSheet: React.FC = () => {
  const { selectedAgentId, closeAgentSheet, agents, triggerAgentAction } = useAcp();
  const sheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['65%', '90%'], []);

  const agent = selectedAgentId ? agents[selectedAgentId] : null;

  useEffect(() => {
    if (agent) {
      sheetRef.current?.snapToIndex(0);
    } else {
      sheetRef.current?.close();
    }
  }, [agent]);

  if (!agent) return null;

  const isPaused = agent.status === 'paused';

  return (
    <BottomSheet
      ref={sheetRef}
      index={0}
      snapPoints={snapPoints}
      enablePanDownToClose
      onClose={closeAgentSheet}
      backgroundStyle={styles.sheetBg}
      handleIndicatorStyle={styles.handle}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.55} />
      )}
    >
      <BottomSheetScrollView contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.botBadge}>
              <Bot size={18} color={colors.purple} />
            </View>
            <View>
              <Text style={styles.title}>{agent.name} · 节点详情</Text>
              <Text style={styles.meta}>
                {ROLE_LABELS[agent.role] ?? agent.role} · {(agent.tokensUsed / 1000).toFixed(1)}k Token · {agent.elapsedSeconds}秒
              </Text>
            </View>
          </View>
          <TouchableOpacity onPress={closeAgentSheet} style={styles.closeBtn}>
            <X size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Progress Status */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>执行进度</Text>
          <View style={styles.progressList}>
            {agent.progressItems.map((item) => (
              <View key={item.id} style={styles.progressItem}>
                {item.done ? (
                  <CheckCircle2 size={15} color={colors.emerald} />
                ) : (
                  <Circle size={15} color={colors.textMuted} />
                )}
                <Text style={[styles.progressLabel, !item.done && styles.progressPending]}>
                  {item.label}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Quick Test Log */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>快捷测试日志</Text>
          <View style={styles.testBanner}>
            <CheckCircle2 size={16} color={colors.emeraldGlow} />
            <Text style={styles.testBannerText}>{agent.testSummary}</Text>
          </View>

          <View style={styles.logBox}>
            {agent.logs.map((line, i) => (
              <Text key={`${agent.id}-log-${i}`} style={styles.logLine}>
                {line}
              </Text>
            ))}
          </View>
        </View>

        {/* Single-tap Thumb Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>单手快捷操作</Text>
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.actionBtn}
              activeOpacity={0.8}
              onPress={() => triggerAgentAction(agent.id, 'rerun')}
            >
              <RotateCcw size={14} color={colors.cyanBright} />
              <Text style={styles.actionText}>重跑测试</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionBtn}
              activeOpacity={0.8}
              onPress={() => triggerAgentAction(agent.id, 'view-log')}
            >
              <FileText size={14} color={colors.textSecondary} />
              <Text style={styles.actionText}>查看日志</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, isPaused && styles.actionBtnActive]}
              activeOpacity={0.8}
              onPress={() => triggerAgentAction(agent.id, 'pause')}
            >
              {isPaused ? (
                <Play size={14} color={colors.emeraldGlow} />
              ) : (
                <Pause size={14} color={colors.amber} />
              )}
              <Text style={styles.actionText}>{isPaused ? '继续' : '暂停'}</Text>
            </TouchableOpacity>
          </View>
        </View>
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
    paddingBottom: 32,
    gap: 16,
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
  },
  botBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.purpleDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  meta: {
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
  section: {
    gap: 8,
  },
  sectionTitle: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  progressList: {
    gap: 8,
  },
  progressItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressLabel: {
    color: colors.textPrimary,
    fontSize: 13,
    flex: 1,
  },
  progressPending: {
    color: colors.textSecondary,
  },
  testBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.emeraldDim,
    borderWidth: 1,
    borderColor: colors.borderEmerald,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  testBannerText: {
    color: colors.emeraldGlow,
    fontSize: 13,
    fontWeight: '700',
  },
  logBox: {
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    gap: 4,
  },
  logLine: {
    color: colors.textSecondary,
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: 11,
  },
  actionBtnActive: {
    borderColor: colors.borderEmerald,
    backgroundColor: colors.emeraldDim,
  },
  actionText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
});
