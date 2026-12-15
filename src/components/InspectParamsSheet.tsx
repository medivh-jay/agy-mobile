import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { ShieldAlert, X } from 'lucide-react-native';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';

export const InspectParamsSheet: React.FC = () => {
  const { inspectApproval, setInspectApproval } = useAcp();
  const sheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['65%', '90%'], []);

  useEffect(() => {
    if (inspectApproval) {
      sheetRef.current?.snapToIndex(0);
    } else {
      sheetRef.current?.close();
    }
  }, [inspectApproval]);

  if (!inspectApproval) return null;

  return (
    <BottomSheet
      ref={sheetRef}
      index={0}
      snapPoints={snapPoints}
      enablePanDownToClose
      onClose={() => setInspectApproval(null)}
      backgroundStyle={styles.sheetBg}
      handleIndicatorStyle={styles.handle}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.6} />
      )}
    >
      <BottomSheetScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <ShieldAlert size={18} color={colors.amber} />
            <View>
              <Text style={styles.title}>工具调用参数详情</Text>
              <Text style={styles.sub}>
                {inspectApproval.toolName} · 发起节点：{inspectApproval.agentName}
              </Text>
            </View>
          </View>
          <TouchableOpacity style={styles.closeBtn} onPress={() => setInspectApproval(null)}>
            <X size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>调用原因</Text>
        <Text style={styles.bodyText}>{inspectApproval.rationale}</Text>

        <Text style={styles.label}>JSON-RPC 完整参数</Text>
        <View style={styles.jsonBox}>
          <Text style={styles.jsonText}>{JSON.stringify(inspectApproval.params, null, 2)}</Text>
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
    gap: 12,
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
  title: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  sub: {
    color: colors.textSecondary,
    fontSize: 11,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  bodyText: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  jsonBox: {
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  jsonText: {
    color: colors.cyanBright,
    fontFamily: monoFont,
    fontSize: 12,
    lineHeight: 18,
  },
});
