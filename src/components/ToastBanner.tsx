import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAcp } from '../store/AcpContext';
import { colors, radii } from '../theme/tokens';

export const ToastBanner: React.FC = () => {
  const { toast } = useAcp();
  if (!toast) return null;

  const accent =
    toast.tone === 'emerald'
      ? colors.emerald
      : toast.tone === 'danger'
        ? colors.danger
        : toast.tone === 'amber'
          ? colors.amber
          : colors.blue;

  return (
    <View style={styles.overlay} pointerEvents="none">
      <View style={[styles.pill, { borderColor: accent }]}>
        <View style={[styles.dot, { backgroundColor: accent }]} />
        <Text style={styles.text} numberOfLines={1}>
          {toast.text}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 66,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 100,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(17, 24, 39, 0.96)',
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  text: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
});
