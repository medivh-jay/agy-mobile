import React, { useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Brain, Check, Cpu, RefreshCw, X } from 'lucide-react-native';
import { THINKING_EFFORT_OPTIONS } from '../services/presets';
import { useAcp } from '../store/AcpContext';
import { colors, radii, spacing } from '../theme/tokens';

export const ModelConfigSheet: React.FC = () => {
  const {
    isModelSheetOpen,
    closeModelSheet,
    activeModelFamilyId,
    thinkingEffort,
    modelFamilies,
    isLoadingModels,
    refreshAgyModels,
    applyModelAndEffort,
  } = useAcp();

  const sheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['68%', '88%'], []);

  useEffect(() => {
    if (isModelSheetOpen) {
      sheetRef.current?.snapToIndex(0);
      if (modelFamilies.length === 0) {
        refreshAgyModels();
      }
    } else {
      sheetRef.current?.close();
    }
  }, [isModelSheetOpen, modelFamilies.length, refreshAgyModels]);

  if (!isModelSheetOpen) return null;

  const currentFamily =
    modelFamilies.find((f) => f.id === activeModelFamilyId) ?? modelFamilies[0] ?? null;

  const supportedEfforts = currentFamily?.supportedEfforts ?? [];
  const effortOptions = THINKING_EFFORT_OPTIONS.filter((o) => supportedEfforts.includes(o.key));
  const activeEffortIdx = Math.max(
    0,
    effortOptions.findIndex((o) => o.key === thinkingEffort),
  );
  const activeEffortObj = effortOptions[activeEffortIdx];
  const fillPercent =
    effortOptions.length > 1 ? (activeEffortIdx / (effortOptions.length - 1)) * 100 : 100;

  return (
    <BottomSheet
      ref={sheetRef}
      index={0}
      snapPoints={snapPoints}
      enablePanDownToClose
      onClose={closeModelSheet}
      backgroundStyle={styles.sheetBg}
      handleIndicatorStyle={styles.handle}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />
      )}
    >
      <BottomSheetScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Cpu size={17} color={colors.cyanBright} />
            <View>
              <Text style={styles.title}>模型与思考级别</Text>
              <Text style={styles.sub}>动态读取自远端 agy · 实时同步当前会话</Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={refreshAgyModels}
              style={styles.iconBtn}
              disabled={isLoadingModels}
            >
              {isLoadingModels ? (
                <ActivityIndicator size="small" color={colors.cyanBright} />
              ) : (
                <RefreshCw size={15} color={colors.cyanBright} />
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={closeModelSheet} style={styles.iconBtn}>
              <X size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>

        {modelFamilies.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              {isLoadingModels
                ? '正在通过 agy models 拉取可用模型列表...'
                : '尚未获取到模型列表，请先连接 Coder Workspace 或点击右上角刷新按钮。'}
            </Text>
          </View>
        ) : (
          <>
            {/* Codex-style Horizontal Segmented Progress Bar for Thinking Effort */}
            {currentFamily && effortOptions.length > 0 && (
              <View style={styles.effortPanel}>
                <View style={styles.effortHeaderRow}>
                  <View style={styles.sectionHeader}>
                    <Brain size={14} color={colors.cyanPill} />
                    <Text style={styles.sectionLabel}>思考强度</Text>
                  </View>
                  <Text style={styles.effortActiveBadge}>
                    {activeEffortObj?.label ?? thinkingEffort.toUpperCase()}
                  </Text>
                </View>

                {/* Horizontal Track + Fill + Interactive Step Nodes */}
                <View style={styles.sliderWrap}>
                  <View style={styles.trackBg}>
                    <View style={[styles.trackFill, { width: `${fillPercent}%` }]} />
                  </View>

                  <View style={styles.nodesRow}>
                    {effortOptions.map((opt, idx) => {
                      const reached = idx <= activeEffortIdx;
                      const isCurrent = idx === activeEffortIdx;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          style={styles.nodeHitbox}
                          activeOpacity={0.8}
                          onPress={() => applyModelAndEffort(currentFamily.id, opt.key)}
                        >
                          <View
                            style={[
                              styles.nodeDot,
                              reached && styles.nodeDotReached,
                              isCurrent && styles.nodeDotCurrent,
                            ]}
                          />
                          <Text
                            style={[
                              styles.nodeLabel,
                              isCurrent && styles.nodeLabelCurrent,
                            ]}
                          >
                            {opt.shortLabel}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {activeEffortObj && (
                  <Text style={styles.effortDescText}>{activeEffortObj.desc}</Text>
                )}
              </View>
            )}

            {/* Compact Model List */}
            <View style={styles.sectionHeader}>
              <Cpu size={14} color={colors.emeraldGlow} />
              <Text style={styles.sectionLabel}>
                选择模型（{modelFamilies.length}）
              </Text>
            </View>
            <View style={styles.modelList}>
              {modelFamilies.map((family) => {
                const selected = family.id === currentFamily?.id;
                return (
                  <TouchableOpacity
                    key={family.id}
                    style={[styles.modelRow, selected && styles.modelRowActive]}
                    activeOpacity={0.82}
                    onPress={() => applyModelAndEffort(family.id, thinkingEffort)}
                  >
                    <View style={styles.modelLeft}>
                      <Text style={[styles.modelName, selected && styles.modelNameActive]}>
                        {family.label}
                      </Text>
                      <View
                        style={[
                          styles.providerBadge,
                          family.provider === 'Gemini' ? styles.badgeGemini : styles.badgeClaude,
                        ]}
                      >
                        <Text
                          style={[
                            styles.providerText,
                            { color: family.provider === 'Gemini' ? colors.cyanBright : colors.amber },
                          ]}
                        >
                          {family.provider}
                        </Text>
                      </View>
                    </View>
                    {selected && <Check size={16} color={colors.cyanPill} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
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
    paddingBottom: 34,
    gap: 14,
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  sub: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: 12.5,
    lineHeight: 19,
  },
  effortPanel: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  effortHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  effortActiveBadge: {
    color: colors.cyanPill,
    fontSize: 12,
    fontWeight: '800',
  },
  sliderWrap: {
    position: 'relative',
    paddingTop: 6,
  },
  trackBg: {
    position: 'absolute',
    top: 13,
    left: 20,
    right: 20,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#233147',
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    backgroundColor: colors.cyanPill,
    borderRadius: 3,
  },
  nodesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  nodeHitbox: {
    alignItems: 'center',
    gap: 6,
    minWidth: 44,
  },
  nodeDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.bgElevated,
    borderWidth: 2,
    borderColor: '#334155',
  },
  nodeDotReached: {
    backgroundColor: colors.emerald,
    borderColor: colors.cyanPill,
  },
  nodeDotCurrent: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.cyanPill,
    borderColor: '#FFFFFF',
    borderWidth: 2.5,
  },
  nodeLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  nodeLabelCurrent: {
    color: colors.textPrimary,
    fontWeight: '800',
  },
  effortDescText: {
    color: colors.textSecondary,
    fontSize: 11.5,
  },
  modelList: {
    gap: 7,
  },
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  modelRowActive: {
    borderColor: colors.borderCyan,
    backgroundColor: '#152538',
  },
  modelLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  modelName: {
    color: colors.textSecondary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  modelNameActive: {
    color: colors.textPrimary,
  },
  providerBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  badgeGemini: {
    backgroundColor: colors.blueDim,
  },
  badgeClaude: {
    backgroundColor: colors.amberDim,
  },
  providerText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
});
