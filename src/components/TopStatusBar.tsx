import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { Wifi } from 'lucide-react-native';
import { useAcp } from '../store/AcpContext';
import { colors, spacing } from '../theme/tokens';

export const TopStatusBar: React.FC = () => {
  const {
    connectionStatus,
    latencyMs,
    activeModel,
    thinkingEffort,
    connectionMode,
    openModelSheet,
  } = useAcp();

  const effortShort =
    thinkingEffort === 'xhigh'
      ? 'XHigh'
      : thinkingEffort[0].toUpperCase() + thinkingEffort.slice(1);

  const statusColor =
    connectionStatus === 'connected'
      ? colors.emerald
      : connectionStatus === 'connecting' || connectionStatus === 'reconnecting'
        ? colors.amber
        : colors.danger;

  const statusLabel =
    connectionStatus === 'connected'
      ? connectionMode === 'coder-pty'
        ? 'agy • Coder PTY 已连接'
        : `agy • ${connectionMode.toUpperCase()} 已连接`
      : connectionStatus === 'connecting'
        ? 'agy • 连接中...'
        : 'agy • 未连接';

  return (
    <View style={styles.container}>
      <View style={styles.leftGroup}>
        <View style={styles.logoWrap}>
          <Svg width={26} height={26} viewBox="0 0 28 28">
            <Defs>
              <LinearGradient id="agyGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0%" stopColor="#38BDF8" />
                <Stop offset="100%" stopColor="#2DD4BF" />
              </LinearGradient>
            </Defs>
            <Path
              d="M14 2.5L24.5 23.5H19.4L14 12.2L8.6 23.5H3.5L14 2.5Z"
              fill="url(#agyGrad)"
            />
            <Path d="M10.2 19.2H17.8L16.1 22.3H11.9L10.2 19.2Z" fill="#0B0F17" />
          </Svg>
        </View>
        <View>
          <Text style={styles.brandTitle}>Antigravity</Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={styles.statusSub}>{statusLabel}</Text>
          </View>
        </View>
      </View>

      <View style={styles.rightGroup}>
        <TouchableOpacity style={styles.metricsCol} activeOpacity={0.75} onPress={openModelSheet}>
          <View style={styles.latencyRow}>
            <Wifi size={12} color={statusColor} />
            <Text style={[styles.latencyText, { color: statusColor }]}>
              {connectionStatus === 'connected' ? `${latencyMs}ms` : '--'}
            </Text>
          </View>
          <Text style={styles.modelText}>
            {activeModel} · {effortShort}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    backgroundColor: colors.bg,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusSub: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '500',
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  metricsCol: {
    alignItems: 'flex-end',
  },
  latencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  latencyText: {
    fontSize: 12,
    fontWeight: '700',
  },
  modelText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  menuBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.cardSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  panelBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  panelBadgeText: {
    color: colors.textInverse,
    fontSize: 9,
    fontWeight: '800',
  },
});
