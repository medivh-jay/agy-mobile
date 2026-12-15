import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { ArrowRight, Check, GitFork, Search, Terminal, X } from 'lucide-react-native';
import { colors, monoFont, radii, spacing } from '../theme/tokens';
import { ApprovalRequest } from '../types/acp';

interface SwipeApprovalCardProps {
  request: ApprovalRequest;
  queueIndex: number;
  queueTotal: number;
  onApprove: () => void;
  onDeny: () => void;
  onFork: () => void;
  onInspect: () => void;
}

const SWIPE_THRESHOLD = 95;

export const SwipeApprovalCard: React.FC<SwipeApprovalCardProps> = ({
  request,
  queueIndex,
  queueTotal,
  onApprove,
  onDeny,
  onFork,
  onInspect,
}) => {
  const translateX = useSharedValue(0);

  const panGesture = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .onUpdate((e) => {
      translateX.value = e.translationX;
    })
    .onEnd(() => {
      if (translateX.value > SWIPE_THRESHOLD) {
        translateX.value = withTiming(360, { duration: 180 }, () => {
          translateX.value = 0;
          runOnJS(onApprove)();
        });
      } else if (translateX.value < -SWIPE_THRESHOLD) {
        translateX.value = withTiming(-360, { duration: 180 }, () => {
          translateX.value = 0;
          runOnJS(onDeny)();
        });
      } else {
        translateX.value = withSpring(0, { damping: 16, stiffness: 180 });
      }
    });

  const cardAnimatedStyle = useAnimatedStyle(() => {
    const rotate = interpolate(translateX.value, [-160, 0, 160], [-5, 0, 5]);
    return {
      transform: [{ translateX: translateX.value }, { rotate: `${rotate}deg` }],
    };
  });

  const allowBadgeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [20, 95], [0, 1], 'clamp'),
  }));

  const denyBadgeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-95, -20], [1, 0], 'clamp'),
  }));

  return (
    <View style={styles.outerWrap}>
      <GestureDetector gesture={panGesture}>
        <Animated.View style={[styles.card, cardAnimatedStyle]}>
          {/* Swipe Status Overlays */}
          <Animated.View style={[styles.swipeBadge, styles.swipeAllow, allowBadgeStyle]} pointerEvents="none">
            <Check size={14} color={colors.textInverse} />
            <Text style={styles.swipeAllowText}>放行</Text>
          </Animated.View>
          <Animated.View style={[styles.swipeBadge, styles.swipeDeny, denyBadgeStyle]} pointerEvents="none">
            <X size={14} color={colors.textPrimary} />
            <Text style={styles.swipeDenyText}>拒绝</Text>
          </Animated.View>

          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Check size={16} color={colors.emeraldGlow} />
              <Text style={styles.headerTitle}>Force-Ask 权限审批</Text>
            </View>
            <Text style={styles.queueText}>
              {queueIndex + 1} / {queueTotal}
            </Text>
          </View>

          {/* Tool Authorization Subheader */}
          <View style={styles.authRow}>
            <Terminal size={14} color={colors.cyanBright} />
            <Text style={[styles.authLabel, { flex: 1 }]} numberOfLines={1}>
              ACP 授权请求：{request.toolName.replace(/\s+/g, ' ')}
            </Text>
          </View>
          <Text style={styles.rationale} numberOfLines={1}>
            {request.agentName} · {request.rationale.replace(/\s+/g, ' ')}
          </Text>

          {/* Bounded Scrollable Command Box */}
          <View style={styles.commandBox}>
            <ScrollView style={styles.commandScroll} nestedScrollEnabled showsVerticalScrollIndicator>
              <Text style={styles.commandText} selectable>
                {request.command}
              </Text>
            </ScrollView>
          </View>

          {/* Inspect & Branch / Fork */}
          <View style={styles.auxRow}>
            <TouchableOpacity style={styles.auxBtn} activeOpacity={0.8} onPress={onInspect}>
              <Search size={13} color={colors.textSecondary} />
              <Text style={styles.auxBtnText}>查看参数</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.auxBtn} activeOpacity={0.8} onPress={onFork}>
              <GitFork size={13} color={colors.cyanBright} />
              <Text style={styles.auxBtnText}>分支回溯</Text>
            </TouchableOpacity>

            <View style={styles.swipeHint}>
              <Text style={styles.swipeHintText}>右滑放行</Text>
              <ArrowRight size={13} color={colors.emeraldGlow} />
            </View>
          </View>
        </Animated.View>
      </GestureDetector>

      {/* Thumb-Anchored Direct Decision Buttons */}
      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.denyBtn} activeOpacity={0.85} onPress={onDeny}>
          <Text style={styles.denyBtnText}>拒绝 / 终止</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.allowBtn} activeOpacity={0.85} onPress={onApprove}>
          <Text style={styles.allowBtnText}>允许执行</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrap: {
    gap: 12,
  },
  card: {
    backgroundColor: '#12222B',
    borderRadius: radii.xl,
    borderWidth: 1.5,
    borderColor: colors.borderEmerald,
    padding: spacing.lg,
    gap: 10,
    position: 'relative',
  },
  swipeBadge: {
    position: 'absolute',
    top: 12,
    zIndex: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  swipeAllow: {
    left: 14,
    backgroundColor: colors.emerald,
  },
  swipeDeny: {
    right: 14,
    backgroundColor: colors.danger,
  },
  swipeAllowText: {
    color: colors.textInverse,
    fontSize: 11,
    fontWeight: '800',
  },
  swipeDenyText: {
    color: colors.textPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(16, 185, 129, 0.2)',
    paddingBottom: 9,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  headerTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  queueText: {
    color: colors.emeraldGlow,
    fontSize: 11,
    fontWeight: '700',
  },
  authRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  authLabel: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  rationale: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  commandBox: {
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  commandScroll: {
    maxHeight: 130,
  },
  commandText: {
    color: colors.textPrimary,
    fontFamily: monoFont,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  auxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  auxBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  auxBtnText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  swipeHint: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  swipeHintText: {
    color: colors.emeraldGlow,
    fontSize: 11,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  denyBtn: {
    flex: 1,
    backgroundColor: colors.dangerDark,
    borderWidth: 1,
    borderColor: colors.borderDanger,
    borderRadius: radii.md,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  denyBtnText: {
    color: '#FEE2E2',
    fontSize: 14,
    fontWeight: '700',
  },
  allowBtn: {
    flex: 1,
    backgroundColor: colors.emerald,
    borderRadius: radii.md,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.emerald,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  allowBtnText: {
    color: colors.textInverse,
    fontSize: 14,
    fontWeight: '800',
  },
});
