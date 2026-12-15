import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Cpu, Rocket, Shield, X } from 'lucide-react-native';
import { ROLE_LABELS, SECURITY_MODE_LABELS } from '../services/presets';
import { useAcp } from '../store/AcpContext';
import { colors, radii, spacing } from '../theme/tokens';
import { AgentRole, GlobalSecurityMode } from '../types/acp';

const ALL_ROLES: AgentRole[] = ['Orchestrator', 'Code Worker', 'Verifier', 'Browser Tester'];
const ITER_OPTIONS = [5, 10, 20];
const BUDGET_OPTIONS = [1, 5, 15];
const SECURITY_OPTIONS: GlobalSecurityMode[] = ['Strict Security', 'Dev Mode', 'Automated'];

export const SwarmAssemblySheet: React.FC = () => {
  const { isSwarmSheetOpen, closeSwarmSheet, swarmPresetGoal, launchCustomSwarm, activeWorkspace } = useAcp();
  const sheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['65%', '90%'], []);

  const [goal, setGoal] = useState('');
  const [roles, setRoles] = useState<AgentRole[]>(['Orchestrator', 'Code Worker', 'Verifier']);
  const [maxIterations, setMaxIterations] = useState(10);
  const [budgetCapUsd, setBudgetCapUsd] = useState(5);
  const [securityLevel, setSecurityLevel] = useState<GlobalSecurityMode>('Strict Security');

  useEffect(() => {
    if (isSwarmSheetOpen) {
      setGoal(swarmPresetGoal || '');
      sheetRef.current?.snapToIndex(0);
    } else {
      sheetRef.current?.close();
    }
  }, [isSwarmSheetOpen, swarmPresetGoal]);

  const toggleRole = (role: AgentRole) => {
    setRoles((prev) =>
      prev.includes(role) ? (prev.length > 1 ? prev.filter((r) => r !== role) : prev) : [...prev, role],
    );
  };

  if (!isSwarmSheetOpen) return null;

  return (
    <BottomSheet
      ref={sheetRef}
      index={0}
      snapPoints={snapPoints}
      enablePanDownToClose
      onClose={closeSwarmSheet}
      backgroundStyle={styles.sheetBg}
      handleIndicatorStyle={styles.handle}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />
      )}
    >
      <BottomSheetScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Cpu size={18} color={colors.cyanBright} />
            <View>
              <Text style={styles.title}>Swarm 编排器</Text>
              <Text style={styles.subtitle}>当前工作区：{activeWorkspace?.name ?? '未连接'}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={closeSwarmSheet} style={styles.closeBtn}>
            <X size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>任务目标</Text>
        <TextInput
          style={styles.goalInput}
          value={goal}
          onChangeText={setGoal}
          placeholder="例如：加固 Webhook 验签解析器并运行集成测试"
          placeholderTextColor={colors.textMuted}
          multiline
        />

        <Text style={styles.sectionLabel}>协作角色（点击切换）</Text>
        <View style={styles.chipWrap}>
          {ALL_ROLES.map((role) => {
            const selected = roles.includes(role);
            return (
              <TouchableOpacity
                key={role}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => toggleRole(role)}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                  {ROLE_LABELS[role] ?? role}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.inlineRow}>
          <View style={styles.inlineCol}>
            <Text style={styles.sectionLabel}>最大迭代次数</Text>
            <View style={styles.chipWrap}>
              {ITER_OPTIONS.map((n) => (
                <TouchableOpacity
                  key={n}
                  style={[styles.miniChip, maxIterations === n && styles.chipSelected]}
                  onPress={() => setMaxIterations(n)}
                >
                  <Text style={[styles.chipText, maxIterations === n && styles.chipTextSelected]}>{n}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.inlineCol}>
            <Text style={styles.sectionLabel}>预算上限</Text>
            <View style={styles.chipWrap}>
              {BUDGET_OPTIONS.map((usd) => (
                <TouchableOpacity
                  key={usd}
                  style={[styles.miniChip, budgetCapUsd === usd && styles.chipSelected]}
                  onPress={() => setBudgetCapUsd(usd)}
                >
                  <Text style={[styles.chipText, budgetCapUsd === usd && styles.chipTextSelected]}>
                    ${usd}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        <Text style={styles.sectionLabel}>安全级别</Text>
        <View style={styles.chipWrap}>
          {SECURITY_OPTIONS.map((sec) => {
            const active = securityLevel === sec;
            return (
              <TouchableOpacity
                key={sec}
                style={[styles.chip, active && styles.chipEmerald]}
                onPress={() => setSecurityLevel(sec)}
              >
                <Shield size={12} color={active ? colors.emeraldGlow : colors.textMuted} />
                <Text style={[styles.chipText, active && { color: colors.emeraldGlow }]}>
                  {SECURITY_MODE_LABELS[sec] ?? sec}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          style={styles.launchBtn}
          activeOpacity={0.85}
          onPress={() =>
            launchCustomSwarm({
              goal: goal.trim() || '多智能体自主协作任务执行',
              roles,
              maxIterations,
              budgetCapUsd,
              securityLevel,
            })
          }
        >
          <Rocket size={16} color={colors.textInverse} />
          <Text style={styles.launchText}>启动 Swarm（{roles.length} 个智能体）</Text>
        </TouchableOpacity>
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
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginTop: 4,
  },
  goalInput: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
    padding: 12,
    fontSize: 14,
    minHeight: 68,
    textAlignVertical: 'top',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  miniChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipSelected: {
    backgroundColor: colors.blueDim,
    borderColor: colors.borderBlue,
  },
  chipEmerald: {
    backgroundColor: colors.emeraldDim,
    borderColor: colors.borderEmerald,
  },
  chipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextSelected: {
    color: colors.cyanBright,
  },
  inlineRow: {
    flexDirection: 'row',
    gap: 12,
  },
  inlineCol: {
    flex: 1,
    gap: 8,
  },
  launchBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.cyanPill,
    borderRadius: radii.md,
    paddingVertical: 14,
  },
  launchText: {
    color: colors.textInverse,
    fontSize: 15,
    fontWeight: '800',
  },
});
