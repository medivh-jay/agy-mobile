import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import {
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  GitFork,
  Globe,
  ListChecks,
  Loader,
  Mic,
  Paperclip,
  Sparkles,
  Terminal,
  Wrench,
  XCircle,
} from 'lucide-react-native';
import { CommandDock } from '../components/CommandDock';
import { MarkdownMessage } from '../components/MarkdownMessage';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';
import { StreamEvent, StreamToolCallItem } from '../types/acp';

function renderToolIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes('command') || lower.includes('shell')) {
    return <Terminal size={12} color={colors.emeraldGlow} />;
  }
  if (lower.includes('file') || lower.includes('edit') || lower.includes('write') || lower.includes('read')) {
    return <FileCode2 size={12} color={colors.cyanBright} />;
  }
  if (lower.includes('web') || lower.includes('search')) {
    return <Globe size={12} color={colors.purple} />;
  }
  if (lower.includes('step') || lower.includes('plan')) {
    return <ListChecks size={12} color={colors.amber} />;
  }
  return <Wrench size={12} color={colors.textSecondary} />;
}

function formatModelLabel(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'unknown' || trimmed === '未加载模型') return '';
  return trimmed
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getLiveThoughtPreview(raw?: string): string {
  if (!raw) return '';
  const lines = raw
    .split(/\r?\n+/)
    .map((l) => l.replace(/^[\s#>*\-•`]+/, '').replace(/\*\*/g, '').trim())
    .filter(Boolean);
  if (lines.length === 0) return '';
  return lines[lines.length - 1];
}

const StreamingRainbowFrame: React.FC<{
  active: boolean;
  children: React.ReactNode;
}> = ({ active, children }) => {
  const rotation = useSharedValue(0);
  const glowOpacity = useSharedValue(active ? 1 : 0);
  const [mountGlow, setMountGlow] = useState(active);
  const [boxSize, setBoxSize] = useState({ w: 360, h: 180 });

  useEffect(() => {
    if (active) {
      setMountGlow(true);
      glowOpacity.value = withTiming(1, {
        duration: 280,
        easing: Easing.out(Easing.cubic),
      });
      rotation.value = 0;
      rotation.value = withRepeat(
        withTiming(360, { duration: 2600, easing: Easing.linear }),
        -1,
        false,
      );
      return;
    }

    // Gently fade the rainbow glow out over 780ms while keeping geometry identical (zero jump!)
    glowOpacity.value = withTiming(0, {
      duration: 780,
      easing: Easing.out(Easing.cubic),
    });
    const t = setTimeout(() => {
      setMountGlow(false);
    }, 820);
    return () => clearTimeout(t);
  }, [active, glowOpacity, rotation]);

  const glowWrapStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
  }));

  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  // Circumscribing square guarantees 100% edge coverage at every angle & any expanded card height
  const diag = Math.ceil(Math.hypot(boxSize.w, boxSize.h)) + 24;
  const spinnerLayout = {
    width: diag,
    height: diag,
    left: (boxSize.w - diag) / 2,
    top: (boxSize.h - diag) / 2,
  };

  return (
    <View
      style={styles.rainbowOuter}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (Math.abs(width - boxSize.w) > 2 || Math.abs(height - boxSize.h) > 2) {
          setBoxSize({ w: width, h: height });
        }
      }}
    >
      {mountGlow && (
        <Animated.View style={[styles.rainbowGlowLayer, glowWrapStyle]} pointerEvents="none">
          <Animated.View style={[styles.rainbowSpinner, spinnerLayout, spinStyle]}>
            <LinearGradient
              colors={['#22D3EE', '#3B82F6', '#A855F7', '#EC4899', '#F59E0B', '#10B981', '#22D3EE']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.rainbowGradient}
            />
          </Animated.View>
        </Animated.View>
      )}
      <View style={styles.rainbowInner}>{children}</View>
    </View>
  );
};

const AssistantTurnCard: React.FC<{
  ev: StreamEvent;
  showThinking: boolean;
  onInspectAgent: (agentId: string) => void;
}> = ({ ev, showThinking, onInspectAgent }) => {
  const [thoughtOpen, setThoughtOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [expandedToolIds, setExpandedToolIds] = useState<Record<string, boolean>>({});

  const toggleToolDetail = (id: string) => {
    setExpandedToolIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toolCalls = ev.toolCalls ?? [];
  const runningTool = [...toolCalls].reverse().find((t) => t.status === 'running');
  const latestTool = runningTool ?? toolCalls[toolCalls.length - 1];
  const hasRunningTool = Boolean(runningTool);
  const errorCount = toolCalls.filter((t) => t.status === 'error').length;
  const isStreamingCard = Boolean(ev.isStreaming || ev.statusChip?.label === '流式输出中');
  const isStreamingThought = isStreamingCard && !ev.message;
  const displayChip = ev.statusChip?.label === '流式输出中' ? undefined : ev.statusChip;

  return (
    <StreamingRainbowFrame active={isStreamingCard}>
      {/* Antigravity Turn Header */}
      <TouchableOpacity
        style={styles.assistantHeader}
        activeOpacity={0.75}
        onPress={() => onInspectAgent(ev.agentId)}
      >
        <View style={styles.assistantBrand}>
          <View style={styles.agyBadge}>
            <Sparkles size={12} color={colors.cyanBright} />
          </View>
          <Text style={styles.assistantName}>{ev.agentName || 'Antigravity'}</Text>
          {formatModelLabel(ev.model) ? (
            <Text style={styles.modelPill}>{formatModelLabel(ev.model)}</Text>
          ) : null}
        </View>
        <Text style={styles.timestamp}>{ev.timestamp}</Text>
      </TouchableOpacity>

      {/* Collapsible Thought Block (Official Antigravity Style) */}
      {showThinking && Boolean(ev.thinking) && (
        <View style={styles.accordionCard}>
          <TouchableOpacity
            style={styles.accordionHeader}
            activeOpacity={0.75}
            onPress={() => setThoughtOpen((v) => !v)}
          >
            <Brain size={13} color={colors.purple} />
            <Text style={styles.accordionTitle} numberOfLines={1}>
              {isStreamingThought ? '思考中' : '思考过程'}
            </Text>
            {!thoughtOpen ? (
              <Text
                style={styles.accordionPreview}
                numberOfLines={1}
                ellipsizeMode={isStreamingThought ? 'head' : 'tail'}
              >
                {getLiveThoughtPreview(ev.thinking)}
              </Text>
            ) : (
              <View style={{ flex: 1 }} />
            )}
            {thoughtOpen ? (
              <ChevronDown size={14} color={colors.textMuted} />
            ) : (
              <ChevronRight size={14} color={colors.textMuted} />
            )}
          </TouchableOpacity>

          {thoughtOpen && (
            <View style={styles.thoughtBody}>
              <Text style={styles.thoughtText} selectable>
                {ev.thinking}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Collapsible Tool Calls Activity Group */}
      {toolCalls.length > 0 && (
        <View style={styles.accordionCard}>
          <TouchableOpacity
            style={styles.accordionHeader}
            activeOpacity={0.75}
            onPress={() => setToolsOpen((v) => !v)}
          >
            {hasRunningTool ? (
              <Loader size={13} color={colors.cyanBright} />
            ) : errorCount > 0 ? (
              <XCircle size={13} color={colors.amber} />
            ) : (
              <CheckCircle2 size={13} color={colors.emerald} />
            )}
            {hasRunningTool ? (
              <>
                <Text
                  style={styles.accordionLiveCmd}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {runningTool?.summary || `正在执行工具 (${toolCalls.length})`}
                </Text>
                {toolCalls.length > 1 && (
                  <Text style={styles.accordionStepBadge}>{toolCalls.length}</Text>
                )}
              </>
            ) : (
              <>
                <Text style={styles.accordionTitle} numberOfLines={1}>
                  {`已执行 ${toolCalls.length} 个步骤${errorCount > 0 ? ` · ${errorCount} 异常` : ''}`}
                </Text>
                {!toolsOpen && latestTool?.summary ? (
                  <Text
                    style={styles.accordionToolPreview}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {latestTool.summary}
                  </Text>
                ) : (
                  <View style={{ flex: 1 }} />
                )}
              </>
            )}
            {toolsOpen ? (
              <ChevronDown size={14} color={colors.textMuted} />
            ) : (
              <ChevronRight size={14} color={colors.textMuted} />
            )}
          </TouchableOpacity>

          {toolsOpen && (
            <View style={styles.toolsList}>
              {toolCalls.map((tc: StreamToolCallItem) => {
                const detailOpen = !!expandedToolIds[tc.id];
                return (
                  <View key={tc.id} style={styles.toolItem}>
                    <TouchableOpacity
                      style={styles.toolRow}
                      activeOpacity={0.75}
                      onPress={() => tc.output && toggleToolDetail(tc.id)}
                    >
                      {renderToolIcon(tc.name)}
                      <Text style={styles.toolSummary} numberOfLines={1}>
                        {tc.summary}
                      </Text>
                      {tc.status === 'error' ? (
                        <XCircle size={12} color={colors.coral} />
                      ) : tc.status === 'running' ? (
                        <Loader size={12} color={colors.cyanBright} />
                      ) : (
                        <CheckCircle2 size={12} color={colors.emerald} />
                      )}
                    </TouchableOpacity>

                    {detailOpen && Boolean(tc.output) && (
                      <View style={styles.toolOutputBox}>
                        <Text style={styles.toolOutputText} selectable>
                          {tc.output}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Instant Waiting Indicator before First Token Arrives */}
      {isStreamingCard && !ev.thinking && !ev.message && toolCalls.length === 0 && (
        <View style={styles.waitingRow}>
          <ActivityIndicator size="small" color={colors.cyanBright} />
          <Text style={styles.waitingText}>正在响应，思考中…</Text>
        </View>
      )}

      {/* Main Markdown Assistant Response */}
      {Boolean(ev.message) && (
        <View style={styles.markdownWrap}>
          <MarkdownMessage content={ev.message} />
        </View>
      )}

      {/* Subtle Footer Metadata (never renders '流式输出中' pill) */}
      {(ev.tokens || displayChip) && (
        <View style={styles.footerRow}>
          {displayChip && (
            <View style={styles.footerBadge}>
              <Text style={styles.footerBadgeText}>{displayChip.label}</Text>
            </View>
          )}
          {ev.tokens ? (
            <Text style={styles.tokenText}>{(ev.tokens / 1000).toFixed(1)}k tokens</Text>
          ) : null}
        </View>
      )}
    </StreamingRainbowFrame>
  );
};

export const StreamScreen: React.FC = () => {
  const {
    streamEvents,
    activeWorkspace,
    openAgentSheet,
    openConversationSheet,
    forkCurrentConversation,
    setAuxiliaryView,
    artifacts,
    agents,
    activeSessionId,
    showThinking,
  } = useAcp();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const hasScrolledInitial = useRef(false);

  useEffect(() => {
    hasScrolledInitial.current = false;
  }, [activeSessionId]);

  useEffect(() => {
    if (streamEvents.length === 0) return;
    const t = setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: hasScrolledInitial.current });
      hasScrolledInitial.current = true;
    }, 60);
    return () => clearTimeout(t);
  }, [streamEvents.length, activeSessionId]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const subShow = Keyboard.addListener(showEvent, (e) => {
      const h = e.endCoordinates?.height ?? 0;
      setKeyboardHeight(h);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    });
    const subHide = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  return (
    <View style={[styles.root, keyboardHeight > 0 && { paddingBottom: keyboardHeight }]}>
      {/* Task Context Header — tap to switch conversation, quick Fork & Artifacts */}
      <View style={styles.headerWrap}>
        <View style={styles.taskBarRow}>
          <TouchableOpacity
            style={styles.taskBar}
            activeOpacity={0.8}
            onPress={openConversationSheet}
          >
            <View style={styles.taskBarLeft}>
              <CheckCircle2 size={15} color={colors.cyanBright} />
              <Text style={styles.taskBarTitle} numberOfLines={1}>
                {activeWorkspace
                  ? `${activeWorkspace.name} · ${activeSessionId ? `会话 ${activeSessionId.slice(0, 8)}` : '新会话'}`
                  : '尚未连接 ACP 会话'}
              </Text>
            </View>
            <ChevronDown size={16} color={colors.cyanBright} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerIconBtn}
            activeOpacity={0.8}
            onPress={forkCurrentConversation}
          >
            <GitFork size={14} color={colors.cyanBright} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerIconBtn}
            activeOpacity={0.8}
            onPress={() => setAuxiliaryView('artifacts')}
          >
            <FileText size={14} color={artifacts.length > 0 ? colors.emeraldGlow : colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Quick Agent Roster Pills */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.agentPillsRow}>
          {Object.values(agents).map((agent) => (
            <TouchableOpacity
              key={agent.id}
              style={styles.agentQuickPill}
              activeOpacity={0.78}
              onPress={() => openAgentSheet(agent.id)}
            >
              <View
                style={[
                  styles.agentDot,
                  {
                    backgroundColor:
                      agent.status === 'passed'
                        ? colors.emerald
                        : agent.status === 'running'
                          ? colors.blue
                          : agent.status === 'paused'
                            ? colors.amber
                            : colors.textMuted,
                  },
                ]}
              />
              <Text style={styles.agentQuickText}>{agent.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Official Antigravity-Style Conversation Feed */}
      <ScrollView
        ref={scrollRef}
        style={styles.streamScroll}
        contentContainerStyle={styles.streamContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          scrollRef.current?.scrollToEnd({ animated: hasScrolledInitial.current });
          hasScrolledInitial.current = true;
        }}
      >
        {streamEvents.length === 0 ? (
          <View style={styles.emptyStream}>
            <Text style={styles.emptyStreamTitle}>暂无实时任务流</Text>
            <Text style={styles.emptyStreamSub}>
              从工作台点击任意历史对话，或在下方输入指令，Antigravity 的思考过程、工具步骤与 Markdown 回复将完整呈现在这里。
            </Text>
          </View>
        ) : null}

        {streamEvents.map((ev) =>
          ev.isUser ? (
            <View key={ev.id} style={styles.userRow}>
              <View style={styles.userBubble}>
                {ev.attachments && ev.attachments.length > 0 && (
                  <View style={styles.userAttachRow}>
                    {ev.attachments.map((att) =>
                      att.kind === 'image' ? (
                        <Image
                          key={att.id}
                          source={{ uri: att.uri }}
                          style={styles.userAttachImg}
                        />
                      ) : (
                        <View key={att.id} style={styles.userAttachFile}>
                          {att.kind === 'audio' ? (
                            <Mic size={11} color={colors.emeraldGlow} />
                          ) : (
                            <Paperclip size={11} color={colors.cyanBright} />
                          )}
                          <Text style={styles.userAttachFileName} numberOfLines={1}>
                            {att.name}
                          </Text>
                        </View>
                      ),
                    )}
                  </View>
                )}
                {Boolean(ev.message) && <MarkdownMessage content={ev.message} isUser />}
                <Text style={styles.userTime}>{ev.timestamp}</Text>
              </View>
            </View>
          ) : (
            <AssistantTurnCard
              key={ev.id}
              ev={ev}
              showThinking={showThinking}
              onInspectAgent={openAgentSheet}
            />
          ),
        )}
      </ScrollView>

      {/* Bottom Message Input + Voice F6 */}
      <CommandDock showInput showChips={false} />
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  headerWrap: {
    paddingHorizontal: spacing.lg,
    gap: 7,
    paddingBottom: spacing.xs,
  },
  taskBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  taskBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  taskBarTitle: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  agentPillsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  agentQuickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.cardSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  agentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  agentQuickText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  streamScroll: {
    flex: 1,
  },
  streamContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    gap: 14,
  },
  emptyStream: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    gap: 8,
    marginTop: spacing.md,
  },
  emptyStreamTitle: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  emptyStreamSub: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  userRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  userBubble: {
    maxWidth: '88%',
    backgroundColor: '#162B47',
    borderRadius: radii.lg,
    borderBottomRightRadius: 4,
    borderWidth: 1,
    borderColor: colors.borderBlue,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 4,
  },
  userTime: {
    color: colors.textMuted,
    fontSize: 10,
    alignSelf: 'flex-end',
  },
  assistantTurn: {
    backgroundColor: colors.cardSubtle,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 9,
  },
  assistantHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  assistantBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  agyBadge: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: 'rgba(56, 189, 248, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  assistantName: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  modelPill: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: '600',
    backgroundColor: colors.bgElevated,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  timestamp: {
    color: colors.textMuted,
    fontSize: 10.5,
  },
  accordionCard: {
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  accordionTitle: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  accordionPreview: {
    flex: 1,
    minWidth: 0,
    color: colors.textMuted,
    fontSize: 11,
    fontStyle: 'italic',
  },
  accordionLiveCmd: {
    flex: 1,
    minWidth: 0,
    color: colors.cyanBright,
    fontFamily: monoFont,
    fontSize: 11.5,
    fontWeight: '600',
  },
  accordionToolPreview: {
    flex: 1,
    minWidth: 0,
    color: colors.textMuted,
    fontFamily: monoFont,
    fontSize: 11,
  },
  accordionStepBadge: {
    color: colors.textMuted,
    fontFamily: monoFont,
    fontSize: 10.5,
    fontWeight: '700',
    backgroundColor: colors.bgElevated,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
  },
  thoughtBody: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: 'rgba(139, 92, 246, 0.05)',
  },
  thoughtText: {
    color: colors.textSecondary,
    fontSize: 12,
    lineHeight: 18,
  },
  toolsList: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 4,
  },
  toolItem: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  toolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 3,
  },
  toolSummary: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  toolOutputBox: {
    marginTop: 4,
    backgroundColor: colors.bgDeep,
    borderRadius: radii.sm,
    padding: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toolOutputText: {
    color: colors.textSecondary,
    fontFamily: monoFont,
    fontSize: 10.5,
    lineHeight: 15,
  },
  markdownWrap: {
    paddingHorizontal: 2,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  footerBadge: {
    backgroundColor: colors.blueDim,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  footerBadgeText: {
    color: colors.cyanBright,
    fontSize: 10,
    fontWeight: '700',
  },
  tokenText: {
    color: colors.textMuted,
    fontSize: 10,
    marginLeft: 'auto',
  },
  userAttachRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  userAttachImg: {
    width: 72,
    height: 72,
    borderRadius: 8,
    backgroundColor: colors.bgElevated,
  },
  userAttachFile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(11, 15, 23, 0.35)',
    borderRadius: radii.sm,
    paddingHorizontal: 7,
    paddingVertical: 4,
    maxWidth: 180,
  },
  userAttachFileName: {
    color: colors.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  rainbowOuter: {
    position: 'relative',
    borderRadius: radii.lg,
    padding: 1.8,
    overflow: 'hidden',
    backgroundColor: 'rgba(148, 163, 184, 0.12)',
  },
  rainbowGlowLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  rainbowSpinner: {
    position: 'absolute',
  },
  rainbowGradient: {
    width: '100%',
    height: '100%',
  },
  rainbowInner: {
    backgroundColor: colors.bg,
    borderRadius: radii.lg - 1.8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 8,
  },
  waitingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  waitingText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
});
