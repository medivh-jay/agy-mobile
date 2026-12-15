import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Flame } from 'lucide-react-native';
import { colors, radii, spacing } from '../theme/tokens';

interface TokenHeatmapCardProps {
  dailyTokens: Record<string, number>;
  connected: boolean;
  onPressConnect?: () => void;
}

const WEEKS = 15;
const DAYS_PER_WEEK = 7;

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLevelColor(val: number, maxVal: number): string {
  if (val <= 0 || maxVal <= 0) return '#162032';
  const ratio = val / maxVal;
  if (ratio < 0.25) return '#0F3F3A';
  if (ratio < 0.5) return '#0F766E';
  if (ratio < 0.78) return '#10B981';
  return '#2EE8C8';
}

export const TokenHeatmapCard: React.FC<TokenHeatmapCardProps> = ({
  dailyTokens,
  connected,
  onPressConnect,
}) => {
  const { columns, totalTokens, activeDays, maxVal, todayStr, todayTokens } = useMemo(() => {
    // Anchor end date to the latest data date or today
    const keys = Object.keys(dailyTokens).sort();
    const today = new Date();
    const latestKey = keys[keys.length - 1];
    const anchor = latestKey && latestKey > toIsoDate(today) ? new Date(`${latestKey}T12:00:00`) : today;

    // Align grid end to Saturday so columns are clean Sun-Sat weeks
    const end = new Date(anchor);
    const totalCells = WEEKS * DAYS_PER_WEEK;
    const start = new Date(end);
    start.setDate(end.getDate() - (totalCells - 1));

    let max = 0;
    let total = 0;
    let active = 0;
    for (const v of Object.values(dailyTokens)) {
      if (v > 0) {
        total += v;
        active += 1;
        if (v > max) max = v;
      }
    }

    const cols: { date: string; tokens: number }[][] = [];
    for (let w = 0; w < WEEKS; w++) {
      const col: { date: string; tokens: number }[] = [];
      for (let d = 0; d < DAYS_PER_WEEK; d++) {
        const cur = new Date(start);
        cur.setDate(start.getDate() + w * DAYS_PER_WEEK + d);
        const iso = toIsoDate(cur);
        col.push({ date: iso, tokens: dailyTokens[iso] ?? 0 });
      }
      cols.push(col);
    }

    const anchorIso = toIsoDate(anchor);
    return {
      columns: cols,
      totalTokens: total,
      activeDays: active,
      maxVal: max,
      todayStr: anchorIso,
      todayTokens: dailyTokens[anchorIso] ?? 0,
    };
  }, [dailyTokens]);

  const [selectedCell, setSelectedCell] = useState<{ date: string; tokens: number } | null>(null);

  const infoText = selectedCell
    ? `${selectedCell.date} · ${formatTokens(selectedCell.tokens)} tokens`
    : connected
      ? `今日 (${todayStr.slice(5)})：${formatTokens(todayTokens)} tokens`
      : '未连接 · 点击配置 Coder 插件同步真实用量';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Flame size={15} color={colors.cyanPill} />
          <Text style={styles.title}>每日 Token 消耗</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.75}
          disabled={connected || !onPressConnect}
          onPress={onPressConnect}
        >
          <Text style={styles.summaryText}>
            {connected ? `累计 ${formatTokens(totalTokens)} · ${activeDays} 天活跃` : '去连接 ›'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* GitHub-style 7x15 Contribution Grid */}
      <View style={styles.gridWrap}>
        {columns.map((col, cIdx) => (
          <View key={`wk-${cIdx}`} style={styles.weekCol}>
            {col.map((cell) => {
              const isSelected = selectedCell?.date === cell.date;
              return (
                <TouchableOpacity
                  key={cell.date}
                  activeOpacity={0.7}
                  onPress={() => setSelectedCell(cell)}
                  style={[
                    styles.cell,
                    { backgroundColor: getLevelColor(cell.tokens, maxVal) },
                    isSelected && styles.cellSelected,
                  ]}
                />
              );
            })}
          </View>
        ))}
      </View>

      {/* Footer Info + Legend */}
      <View style={styles.footer}>
        <Text style={styles.footerInfo} numberOfLines={1}>
          {infoText}
        </Text>
        <View style={styles.legend}>
          <Text style={styles.legendLabel}>少</Text>
          {['#162032', '#0F3F3A', '#0F766E', '#10B981', '#2EE8C8'].map((bg) => (
            <View key={bg} style={[styles.legendCell, { backgroundColor: bg }]} />
          ))}
          <Text style={styles.legendLabel}>多</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    gap: 9,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  summaryText: {
    color: colors.emeraldGlow,
    fontSize: 11,
    fontWeight: '600',
  },
  gridWrap: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 3,
  },
  weekCol: {
    flex: 1,
    gap: 3,
  },
  cell: {
    aspectRatio: 1,
    borderRadius: 3,
  },
  cellSelected: {
    borderWidth: 1.5,
    borderColor: colors.textPrimary,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  footerInfo: {
    color: colors.textSecondary,
    fontSize: 10.5,
    flex: 1,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  legendLabel: {
    color: colors.textMuted,
    fontSize: 9.5,
  },
  legendCell: {
    width: 9,
    height: 9,
    borderRadius: 2,
  },
});
