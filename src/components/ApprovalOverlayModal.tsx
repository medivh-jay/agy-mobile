import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronLeft, Code2 } from 'lucide-react-native';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';
import { SwipeApprovalCard } from './SwipeApprovalCard';

export const ApprovalOverlayModal: React.FC = () => {
  const { pendingApprovals, resolveApproval } = useAcp();
  const current = pendingApprovals[0] ?? null;
  const [inspecting, setInspecting] = useState(false);

  useEffect(() => {
    setInspecting(false);
  }, [current?.id]);

  return (
    <Modal
      visible={Boolean(current)}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => {
        if (inspecting) setInspecting(false);
      }}
    >
      <View style={styles.overlay}>
        {current &&
          (inspecting ? (
            <View style={styles.inspectCard}>
              <View style={styles.inspectHeader}>
                <TouchableOpacity
                  style={styles.backBtn}
                  activeOpacity={0.75}
                  onPress={() => setInspecting(false)}
                >
                  <ChevronLeft size={16} color={colors.cyanBright} />
                  <Text style={styles.backText}>返回审批</Text>
                </TouchableOpacity>
                <View style={styles.titlePill}>
                  <Code2 size={13} color={colors.cyanBright} />
                  <Text style={styles.titlePillText}>完整参数 JSON</Text>
                </View>
              </View>

              <ScrollView style={styles.jsonBox} contentContainerStyle={styles.jsonContent}>
                <Text style={styles.jsonText} selectable>
                  {JSON.stringify(current.params ?? {}, null, 2)}
                </Text>
              </ScrollView>

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={styles.denyBtn}
                  activeOpacity={0.85}
                  onPress={() => resolveApproval(current.id, 'denied')}
                >
                  <Text style={styles.denyBtnText}>拒绝 / 终止</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.allowBtn}
                  activeOpacity={0.85}
                  onPress={() => resolveApproval(current.id, 'approved')}
                >
                  <Text style={styles.allowBtnText}>允许执行</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.cardWrap}>
              <SwipeApprovalCard
                request={current}
                queueIndex={0}
                queueTotal={pendingApprovals.length}
                onApprove={() => resolveApproval(current.id, 'approved')}
                onDeny={() => resolveApproval(current.id, 'denied')}
                onFork={() => resolveApproval(current.id, 'forked')}
                onInspect={() => setInspecting(true)}
              />
            </View>
          ))}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 8, 15, 0.72)',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingBottom: 28,
  },
  cardWrap: {
    width: '100%',
  },
  inspectCard: {
    backgroundColor: '#12222B',
    borderRadius: radii.xl,
    borderWidth: 1.5,
    borderColor: colors.borderCyan,
    padding: spacing.md,
    maxHeight: '72%',
    gap: 10,
  },
  inspectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 8,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  backText: {
    color: colors.cyanBright,
    fontSize: 13,
    fontWeight: '700',
  },
  titlePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  titlePillText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  jsonBox: {
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: 300,
  },
  jsonContent: {
    padding: 10,
  },
  jsonText: {
    color: '#D8E2F0',
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 16.5,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  denyBtn: {
    flex: 1,
    backgroundColor: colors.danger,
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  denyBtnText: {
    color: colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  allowBtn: {
    flex: 1,
    backgroundColor: colors.emerald,
    borderRadius: radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  allowBtnText: {
    color: colors.textInverse,
    fontSize: 13.5,
    fontWeight: '800',
  },
});
