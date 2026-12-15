import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronDown, ChevronUp, FileCode2, Maximize2, Minimize2 } from 'lucide-react-native';
import { colors, monoFont, radii, spacing } from '../theme/tokens';
import { DiffFile } from '../types/acp';

interface SmartDiffViewProps {
  files: DiffFile[];
  expanded: boolean;
  onToggleExpand: () => void;
}

export const SmartDiffView: React.FC<SmartDiffViewProps> = ({ files, expanded, onToggleExpand }) => {
  const [activeFileId, setActiveFileId] = useState(files[0]?.id ?? '');
  const [expandedFolds, setExpandedFolds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (files.length === 0) {
      setActiveFileId('');
      setExpandedFolds({});
    } else if (!files.some((f) => f.id === activeFileId)) {
      setActiveFileId(files[0].id);
      setExpandedFolds({});
    }
  }, [files, activeFileId]);

  const activeFile = files.find((f) => f.id === activeFileId) ?? files[0];

  const toggleFold = (foldId: string) => {
    setExpandedFolds((prev) => ({ ...prev, [foldId]: !prev[foldId] }));
  };

  if (!activeFile) return null;

  return (
    <View style={[styles.container, expanded && styles.containerExpanded]}>
      {/* Multi-file Tabs */}
      <View style={styles.tabHeader}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {files.map((file) => {
            const isActive = file.id === activeFile.id;
            return (
              <TouchableOpacity
                key={file.id}
                style={[styles.fileTab, isActive && styles.fileTabActive]}
                activeOpacity={0.8}
                onPress={() => setActiveFileId(file.id)}
              >
                <FileCode2 size={13} color={isActive ? colors.cyanBright : colors.textMuted} />
                <Text style={[styles.fileTabText, isActive && styles.fileTabTextActive]}>{file.path}</Text>
                <Text style={styles.delCount}>-{file.deletions}</Text>
                <Text style={styles.addCount}>+{file.additions}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity style={styles.expandBtn} onPress={onToggleExpand}>
          {expanded ? (
            <Minimize2 size={14} color={colors.textSecondary} />
          ) : (
            <Maximize2 size={14} color={colors.textSecondary} />
          )}
        </TouchableOpacity>
      </View>

      {/* Diff Code Body */}
      <ScrollView style={styles.codeScroll} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.codeInner}>
            {activeFile.lines.map((line) => {
              if (line.type === 'fold') {
                const isOpen = !!expandedFolds[line.id];
                return (
                  <View key={line.id}>
                    <TouchableOpacity
                      style={styles.foldBar}
                      activeOpacity={0.75}
                      onPress={() => toggleFold(line.id)}
                    >
                      {isOpen ? (
                        <ChevronUp size={13} color={colors.cyanBright} />
                      ) : (
                        <ChevronDown size={13} color={colors.cyanBright} />
                      )}
                      <Text style={styles.foldText}>
                        {isOpen ? `收起 ${line.foldedCount ?? 0} 行未修改代码` : line.content}
                      </Text>
                    </TouchableOpacity>
                    {isOpen &&
                      line.foldedLines?.map((fl, idx) => (
                        <View key={`${line.id}-${idx}`} style={styles.diffRow}>
                          <Text style={styles.lineNum}>{fl.oldLine}</Text>
                          <Text style={styles.lineNum}>{fl.newLine}</Text>
                          <Text style={styles.codeLine}>{fl.content}</Text>
                        </View>
                      ))}
                  </View>
                );
              }

              const rowBg =
                line.type === 'add'
                  ? colors.diffAddBg
                  : line.type === 'del'
                    ? colors.diffDelBg
                    : 'transparent';
              const textColor =
                line.type === 'add'
                  ? colors.diffAddText
                  : line.type === 'del'
                    ? colors.diffDelText
                    : colors.textSecondary;
              const prefix = line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' ';

              return (
                <View key={line.id} style={[styles.diffRow, { backgroundColor: rowBg }]}>
                  <Text style={styles.lineNum}>{line.oldLine ?? ''}</Text>
                  <Text style={styles.lineNum}>{line.newLine ?? ''}</Text>
                  <Text style={[styles.prefix, { color: textColor }]}>{prefix}</Text>
                  <Text style={[styles.codeLine, { color: textColor }]}>{line.content}</Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.codeBg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    maxHeight: 235,
  },
  containerExpanded: {
    flex: 1,
    maxHeight: undefined,
  },
  tabHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingRight: 8,
  },
  tabsRow: {
    paddingHorizontal: 8,
    paddingVertical: 7,
    gap: 6,
  },
  fileTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.sm,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  fileTabActive: {
    backgroundColor: '#162436',
    borderColor: colors.borderBlue,
  },
  fileTabText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  fileTabTextActive: {
    color: colors.textPrimary,
  },
  delCount: {
    color: colors.coral,
    fontSize: 10,
    fontWeight: '700',
  },
  addCount: {
    color: colors.emeraldGlow,
    fontSize: 10,
    fontWeight: '700',
  },
  expandBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    backgroundColor: colors.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeScroll: {
    flexGrow: 0,
  },
  codeInner: {
    minWidth: '100%',
    paddingVertical: 6,
  },
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2.5,
  },
  lineNum: {
    width: 26,
    color: colors.textMuted,
    fontFamily: monoFont,
    fontSize: 10,
    textAlign: 'right',
    marginRight: 6,
  },
  prefix: {
    width: 12,
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '700',
  },
  codeLine: {
    fontFamily: monoFont,
    fontSize: 11,
    lineHeight: 16,
    paddingRight: 16,
  },
  foldBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.diffFoldBg,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.16)',
    paddingVertical: 5,
    marginVertical: 3,
  },
  foldText: {
    color: colors.cyanBright,
    fontFamily: monoFont,
    fontSize: 11,
    fontWeight: '600',
  },
});
