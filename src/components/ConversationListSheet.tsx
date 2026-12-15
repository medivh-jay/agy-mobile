import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Archive,
  Check,
  GitFork,
  MessageSquare,
  MessageSquarePlus,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { useAcp } from '../store/AcpContext';
import { colors, radii, spacing } from '../theme/tokens';

export const ConversationListSheet: React.FC = () => {
  const {
    isConversationSheetOpen,
    closeConversationSheet,
    activeWorkspace,
    activeSessionId,
    selectConversation,
    startNewConversation,
    forkCurrentConversation,
    compactConversation,
    deleteConversation,
  } = useAcp();

  const [query, setQuery] = useState('');
  const conversations = activeWorkspace?.conversations ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        (c.preview || '').toLowerCase().includes(q),
    );
  }, [conversations, query]);

  return (
    <Modal
      visible={isConversationSheetOpen}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={closeConversationSheet}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={closeConversationSheet} />

        <View style={styles.sheet}>
          <View style={styles.handleWrap}>
            <View style={styles.handle} />
          </View>

          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <MessageSquare size={16} color={colors.cyanBright} />
              <Text style={styles.title} numberOfLines={1}>
                {activeWorkspace
                  ? `${activeWorkspace.name} · 对话 (${conversations.length})`
                  : '切换对话'}
              </Text>
            </View>

            <View style={styles.headerRight}>
              {activeSessionId && (
                <TouchableOpacity
                  style={styles.forkBtn}
                  activeOpacity={0.85}
                  onPress={() => {
                    closeConversationSheet();
                    forkCurrentConversation();
                  }}
                >
                  <GitFork size={12} color={colors.cyanBright} />
                  <Text style={styles.forkBtnText}>Fork</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.newBtn}
                activeOpacity={0.85}
                onPress={() => {
                  closeConversationSheet();
                  startNewConversation();
                }}
              >
                <MessageSquarePlus size={13} color={colors.textInverse} />
                <Text style={styles.newBtnText}>新对话</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.closeBtn} onPress={closeConversationSheet}>
                <X size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {conversations.length > 0 && (
            <View style={styles.searchWrap}>
              <Search size={14} color={colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={query}
                onChangeText={setQuery}
                placeholder="搜索会话标题或 ID..."
                placeholderTextColor={colors.textMuted}
              />
            </View>
          )}

          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {filtered.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>
                  {conversations.length === 0 ? '该项目暂无历史对话' : '未找到匹配的对话'}
                </Text>
                <Text style={styles.emptySub}>
                  {conversations.length === 0
                    ? '点击右上角「新对话」即可在当前项目发起新任务。'
                    : '尝试修改搜索关键词。'}
                </Text>
              </View>
            ) : (
              filtered.map((conv) => {
                const isSelected = activeSessionId === conv.id;
                return (
                  <View key={conv.id} style={[styles.row, isSelected && styles.rowActive]}>
                    <TouchableOpacity
                      style={styles.rowMain}
                      activeOpacity={0.8}
                      onPress={() => {
                        closeConversationSheet();
                        selectConversation(conv);
                      }}
                    >
                      <View
                        style={[
                          styles.dot,
                          { backgroundColor: conv.isActive ? colors.emerald : colors.textMuted },
                        ]}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.convTitle} numberOfLines={1}>
                          {conv.title}
                        </Text>
                        <Text style={styles.convMeta} numberOfLines={1}>
                          {conv.id.slice(0, 8)} · {conv.stepCount} 步 · {conv.lastModified || '最近'}
                        </Text>
                      </View>
                      {isSelected && <Check size={14} color={colors.cyanBright} />}
                    </TouchableOpacity>

                    <View style={styles.rowActions}>
                      <TouchableOpacity
                        style={styles.actionIconBtn}
                        onPress={() => compactConversation(conv.id)}
                      >
                        <Archive size={13} color={colors.textSecondary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.actionIconBtn}
                        onPress={() => deleteConversation(conv.id)}
                      >
                        <Trash2 size={13} color={colors.coral} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(5, 8, 15, 0.65)',
  },
  sheet: {
    backgroundColor: colors.sheet,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.borderStrong,
    maxHeight: '80%',
    minHeight: '45%',
    paddingBottom: 24,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 8,
  },
  handle: {
    backgroundColor: colors.textMuted,
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  forkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.blueDim,
    borderWidth: 1,
    borderColor: colors.borderBlue,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  forkBtnText: {
    color: colors.cyanBright,
    fontSize: 11,
    fontWeight: '700',
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.cyanPill,
    borderRadius: radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  newBtnText: {
    color: colors.textInverse,
    fontSize: 11,
    fontWeight: '800',
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    height: 36,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 12.5,
  },
  listScroll: {
    flexGrow: 0,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    gap: 7,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 11,
    paddingRight: 6,
    paddingVertical: 9,
    gap: 6,
  },
  rowActive: {
    borderColor: colors.borderCyan,
    backgroundColor: '#152233',
  },
  rowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    backgroundColor: colors.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  convTitle: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  convMeta: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 2,
  },
  emptyBox: {
    backgroundColor: colors.cardSubtle,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 5,
  },
  emptyTitle: {
    color: colors.textPrimary,
    fontSize: 13.5,
    fontWeight: '700',
  },
  emptySub: {
    color: colors.textSecondary,
    fontSize: 11.5,
    textAlign: 'center',
  },
});
