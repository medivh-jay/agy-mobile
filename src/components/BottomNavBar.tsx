import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Home, PanelRight, Radio, Wrench, Settings } from 'lucide-react-native';
import { useAcp } from '../store/AcpContext';
import { colors, spacing } from '../theme/tokens';
import { TabRoute } from '../types/acp';

const TABS: { key: TabRoute; label: string; Icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { key: 'hub', label: '工作台', Icon: Home },
  { key: 'stream', label: '任务流', Icon: Radio },
  { key: 'panel', label: '面板', Icon: PanelRight },
  { key: 'tools', label: '工具', Icon: Wrench },
  { key: 'settings', label: '设置', Icon: Settings },
];

export const BottomNavBar: React.FC = () => {
  const { activeTab, setActiveTab, pendingApprovals, triggerHaptic } = useAcp();

  return (
    <View style={styles.container}>
      {TABS.map(({ key, label, Icon }) => {
        const active = activeTab === key;
        const badgeCount = key === 'panel' ? pendingApprovals.length : 0;

        return (
          <TouchableOpacity
            key={key}
            style={styles.tabBtn}
            activeOpacity={0.75}
            onPress={() => {
              triggerHaptic('light');
              setActiveTab(key);
            }}
          >
            <View
              style={[
                styles.iconWrap,
                { backgroundColor: active ? 'rgba(56, 189, 248, 0.16)' : 'transparent' },
              ]}
            >
              <Icon size={20} color={active ? colors.cyanBright : colors.textMuted} />
              {badgeCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{badgeCount}</Text>
                </View>
              )}
            </View>
            <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.bgElevated,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: {
    width: 48,
    height: 28,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  label: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  labelActive: {
    color: colors.cyanBright,
  },
  badge: {
    position: 'absolute',
    top: -1,
    right: 6,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: colors.textInverse,
    fontSize: 9,
    fontWeight: '800',
  },
});
