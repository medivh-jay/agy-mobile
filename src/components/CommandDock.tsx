import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import {
  Brain,
  ChevronDown,
  Cpu,
  FileText,
  ImagePlus,
  Mic,
  Paperclip,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react-native';
import { SLASH_COMMANDS } from '../services/presets';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';
import { PromptAttachment } from '../types/acp';

const ALL_SLASH_SUGGESTIONS: { cmd: string; desc: string }[] = [
  { cmd: '/plan', desc: '分步规划复杂任务方案' },
  { cmd: '/grill-me', desc: '交互式需求访谈对齐设计决策' },
  { cmd: '/goal', desc: '长程自主执行直至达成目标' },
  { cmd: '/swarm', desc: '多智能体协作编排' },
  { cmd: '/teamwork', desc: '大型项目多智能体协同分工' },
  { cmd: '/boost', desc: '深度思考、多视角分析与严格验证' },
  { cmd: '/compact', desc: '压缩总结上下文释放窗口' },
  { cmd: '/schedule', desc: '创建定时或周期调度任务' },
  { cmd: '/browser', desc: '启动网页浏览与交互任务' },
  { cmd: '/learn', desc: '沉淀本次经验为持久化规则' },
  { cmd: '/diff', desc: '打开代码审查与 Diff 面板' },
];

interface CommandDockProps {
  showInput?: boolean;
  showChips?: boolean;
}

export const CommandDock: React.FC<CommandDockProps> = ({ showInput = false, showChips = true }) => {
  const {
    sendCommand,
    showToast,
    triggerHaptic,
    activeModel,
    thinkingEffort,
    openModelSheet,
    permissionMode,
    setPermissionMode,
    draftInput,
    setDraftInput,
    draftAttachments,
    addAttachments,
    removeAttachment,
    isStreaming,
    cancelCurrentPrompt,
    customizations,
  } = useAcp();

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);

  const cyclePermissionMode = () => {
    const order = ['strict', 'accept-edits', 'auto', 'bypass'] as const;
    const next = order[(order.indexOf(permissionMode) + 1) % order.length];
    setPermissionMode(next);
  };

  const permLabel =
    permissionMode === 'bypass'
      ? 'Bypass'
      : permissionMode === 'auto'
        ? 'Auto'
        : permissionMode === 'accept-edits'
          ? '自动编辑'
          : '严格审批';
  const permColor =
    permissionMode === 'bypass'
      ? colors.amber
      : permissionMode === 'auto'
        ? colors.emeraldGlow
        : colors.textSecondary;

  const effortLabel =
    thinkingEffort === 'xhigh'
      ? 'XHigh'
      : thinkingEffort[0].toUpperCase() + thinkingEffort.slice(1);
  const effortColor =
    thinkingEffort === 'xhigh'
      ? colors.purple
      : thinkingEffort === 'high'
        ? colors.emeraldGlow
        : thinkingEffort === 'medium'
          ? colors.cyanBright
          : colors.textSecondary;

  // Dynamic slash command + remote skills autocomplete
  const slashMatches = useMemo(() => {
    if (!showInput) return [];
    const trimmed = draftInput.trimStart();
    if (!trimmed.startsWith('/') || trimmed.includes(' ')) return [];
    const q = trimmed.toLowerCase();
    const skillItems = customizations
      .filter((c) => c.kind === 'skill')
      .map((s) => ({ cmd: `/${s.name}`, desc: s.description || '远端 Skill' }));
    const combined = [...ALL_SLASH_SUGGESTIONS, ...skillItems];
    const seen = new Set<string>();
    return combined
      .filter((item) => {
        if (seen.has(item.cmd)) return false;
        seen.add(item.cmd);
        return item.cmd.toLowerCase().includes(q);
      })
      .slice(0, 6);
  }, [showInput, draftInput, customizations]);

  const pickImages = async () => {
    setAttachMenuOpen(false);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showToast('请允许访问相册以附加图片', 'amber');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        base64: true,
        quality: 0.75,
        selectionLimit: 4,
      });
      if (res.canceled || !res.assets?.length) return;
      const items: PromptAttachment[] = res.assets.map((a, idx) => ({
        id: `img-${Date.now()}-${idx}`,
        kind: 'image',
        name: a.fileName || `image_${idx + 1}.jpg`,
        mimeType: a.mimeType || 'image/jpeg',
        uri: a.uri,
        base64: a.base64 ?? undefined,
        sizeBytes: a.fileSize,
      }));
      addAttachments(items);
      triggerHaptic('light');
    } catch (err) {
      showToast(`选择图片失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
    }
  };

  const pickFiles = async () => {
    setAttachMenuOpen(false);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const items: PromptAttachment[] = [];
      for (let i = 0; i < res.assets.length; i++) {
        const asset = res.assets[i];
        let b64: string | undefined = asset.base64;
        if (!b64 && asset.uri) {
          try {
            b64 = await new ExpoFile(asset.uri).base64();
          } catch {
            // fallback to name-only
          }
        }
        const isImg = (asset.mimeType || '').startsWith('image/');
        items.push({
          id: `file-${Date.now()}-${i}`,
          kind: isImg ? 'image' : 'file',
          name: asset.name || `file_${i + 1}`,
          mimeType: asset.mimeType || 'application/octet-stream',
          uri: asset.uri,
          base64: b64,
          sizeBytes: asset.size,
        });
      }
      addAttachments(items);
      triggerHaptic('light');
    } catch (err) {
      showToast(`选择文件失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
    }
  };

  const handleVoiceStart = async () => {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        showToast('请授予麦克风权限以使用语音输入', 'amber');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setIsRecording(true);
      triggerHaptic('medium');
      showToast('正在录音，松开结束...', 'blue');
    } catch (err) {
      setIsRecording(false);
      showToast(`无法启动录音：${err instanceof Error ? err.message : String(err)}`, 'danger');
    }
  };

  const handleVoiceEnd = async () => {
    if (!isRecording) return;
    setIsRecording(false);
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) {
        showToast('未捕获到有效音频', 'amber');
        return;
      }
      const b64 = await new ExpoFile(uri).base64();
      const audioAtt: PromptAttachment = {
        id: `aud-${Date.now()}`,
        kind: 'audio',
        name: `语音_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.m4a`,
        mimeType: 'audio/m4a',
        uri,
        base64: b64,
      };
      triggerHaptic('success');
      if (showInput) {
        addAttachments([audioAtt]);
        showToast('语音已录制并附加，可补充文字或直接发送', 'emerald');
      } else {
        sendCommand('请听取这段语音指令并直接执行', [audioAtt]);
      }
    } catch (err) {
      showToast(`语音保存失败：${err instanceof Error ? err.message : String(err)}`, 'danger');
    }
  };

  const handleSubmit = () => {
    if (!draftInput.trim() && draftAttachments.length === 0) return;
    setAttachMenuOpen(false);
    sendCommand(draftInput, draftAttachments);
    setDraftInput('');
  };

  return (
    <View style={styles.wrapper}>
      {showChips && (
        <View style={styles.chipsRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {SLASH_COMMANDS.map((cmd) => (
              <TouchableOpacity
                key={cmd}
                style={styles.chip}
                activeOpacity={0.75}
                onPress={() => {
                  if (showInput) {
                    setDraftInput(draftInput ? `${draftInput} ${cmd}` : `${cmd} `);
                  } else {
                    sendCommand(cmd);
                  }
                }}
              >
                <Text style={styles.chipText}>{cmd}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {!showInput && (
            <TouchableOpacity
              style={[styles.voicePill, isRecording && styles.voicePillRecording]}
              activeOpacity={0.85}
              onPressIn={handleVoiceStart}
              onPressOut={handleVoiceEnd}
            >
              <Mic size={14} color={isRecording ? colors.textInverse : colors.cyanBright} />
              <Text style={[styles.voiceText, isRecording && styles.voiceTextRecording]}>
                {isRecording ? '录音中...' : '按住说话'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {showInput && (
        <>
          {/* Slash Command & Skills Autocomplete Popover */}
          {slashMatches.length > 0 && (
            <View style={styles.slashMenu}>
              {slashMatches.map((item) => (
                <TouchableOpacity
                  key={item.cmd}
                  style={styles.slashRow}
                  activeOpacity={0.75}
                  onPress={() => setDraftInput(`${item.cmd} `)}
                >
                  <Text style={styles.slashCmd}>{item.cmd}</Text>
                  <Text style={styles.slashDesc} numberOfLines={1}>
                    {item.desc}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Compact Model, Thinking Effort & Permission Mode Bar */}
          <View style={styles.modelBar}>
            <TouchableOpacity style={styles.modelChip} activeOpacity={0.8} onPress={openModelSheet}>
              <Cpu size={12} color={colors.cyanBright} />
              <Text style={styles.modelChipText} numberOfLines={1}>
                {activeModel}
              </Text>
              <ChevronDown size={12} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.effortChip} activeOpacity={0.8} onPress={openModelSheet}>
              <Brain size={12} color={effortColor} />
              <Text style={[styles.effortChipText, { color: effortColor }]}>{effortLabel}</Text>
              <ChevronDown size={12} color={colors.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.effortChip,
                permissionMode === 'bypass' && styles.bypassChip,
                permissionMode === 'auto' && styles.autoChip,
              ]}
              activeOpacity={0.8}
              onPress={cyclePermissionMode}
            >
              {permissionMode === 'bypass' ? (
                <ShieldAlert size={12} color={colors.amber} />
              ) : (
                <ShieldCheck size={12} color={permColor} />
              )}
              <Text style={[styles.effortChipText, { color: permColor }]}>{permLabel}</Text>
            </TouchableOpacity>
          </View>

          {/* Attachment Preview Strip */}
          {draftAttachments.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.attachPreviewRow}
            >
              {draftAttachments.map((att) => (
                <View key={att.id} style={styles.attachChip}>
                  {att.kind === 'image' ? (
                    <Image source={{ uri: att.uri }} style={styles.attachThumb} />
                  ) : att.kind === 'audio' ? (
                    <View style={styles.attachFileIcon}>
                      <Mic size={14} color={colors.emeraldGlow} />
                    </View>
                  ) : (
                    <View style={styles.attachFileIcon}>
                      <FileText size={14} color={colors.cyanBright} />
                    </View>
                  )}
                  <Text style={styles.attachName} numberOfLines={1}>
                    {att.name}
                  </Text>
                  <TouchableOpacity
                    style={styles.attachRemoveBtn}
                    onPress={() => removeAttachment(att.id)}
                  >
                    <X size={11} color={colors.textPrimary} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          )}

          {/* Attach Action Bar (Image / File) */}
          {attachMenuOpen && (
            <View style={styles.attachMenuRow}>
              <TouchableOpacity style={styles.attachMenuBtn} activeOpacity={0.8} onPress={pickImages}>
                <ImagePlus size={14} color={colors.cyanBright} />
                <Text style={styles.attachMenuText}>相册图片</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.attachMenuBtn} activeOpacity={0.8} onPress={pickFiles}>
                <FileText size={14} color={colors.emeraldGlow} />
                <Text style={styles.attachMenuText}>本地文件</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Full-width Input Box: Attach + Long-press real audio recording + Stop/Send */}
          <Pressable
            style={[styles.inputBox, isRecording && styles.inputBoxRecording]}
            delayLongPress={320}
            onLongPress={handleVoiceStart}
            onPressOut={handleVoiceEnd}
          >
            {!isRecording && (
              <TouchableOpacity
                style={[styles.attachTrigger, attachMenuOpen && styles.attachTriggerActive]}
                onPress={() => setAttachMenuOpen((v) => !v)}
              >
                <Paperclip size={16} color={attachMenuOpen ? colors.cyanBright : colors.textSecondary} />
              </TouchableOpacity>
            )}

            {isRecording ? (
              <View style={styles.recordingBanner}>
                <Mic size={15} color={colors.cyanPill} />
                <Text style={styles.recordingText}>正在录音，松开结束并附加语音...</Text>
              </View>
            ) : (
              <TextInput
                style={styles.input}
                value={draftInput}
                onChangeText={setDraftInput}
                placeholder="输入消息或 / 命令（长按录音）"
                placeholderTextColor={colors.textMuted}
                returnKeyType="send"
                onSubmitEditing={handleSubmit}
              />
            )}

            {!isRecording && isStreaming ? (
              <TouchableOpacity style={styles.stopBtn} onPress={cancelCurrentPrompt}>
                <Square size={13} color="#FFF" fill="#FFF" />
              </TouchableOpacity>
            ) : !isRecording && (draftInput.length > 0 || draftAttachments.length > 0) ? (
              <TouchableOpacity style={styles.sendBtn} onPress={handleSubmit}>
                <Send size={15} color={colors.textInverse} />
              </TouchableOpacity>
            ) : null}
          </Pressable>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.08)',
    gap: 8,
  },
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chipsScroll: {
    gap: 6,
    paddingRight: 4,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  voicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.cardHover,
    borderWidth: 1,
    borderColor: colors.borderBlue,
  },
  voicePillRecording: {
    backgroundColor: colors.cyanPill,
    borderColor: colors.cyanPill,
  },
  voiceText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  voiceTextRecording: {
    color: colors.textInverse,
  },
  slashMenu: {
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderBlue,
    overflow: 'hidden',
  },
  slashRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  slashCmd: {
    color: colors.cyanBright,
    fontFamily: monoFont,
    fontSize: 12,
    fontWeight: '700',
    minWidth: 88,
  },
  slashDesc: {
    color: colors.textSecondary,
    fontSize: 11.5,
    flex: 1,
  },
  modelBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
    flexShrink: 1,
  },
  modelChipText: {
    color: colors.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  effortChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  effortChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  bypassChip: {
    borderColor: colors.amber,
    backgroundColor: colors.amberDim,
  },
  autoChip: {
    borderColor: colors.borderEmerald,
    backgroundColor: colors.emeraldDim,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 8,
    paddingRight: 6,
    height: 44,
  },
  inputBoxRecording: {
    borderColor: colors.cyanPill,
    backgroundColor: '#122933',
  },
  input: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 14,
  },
  recordingBanner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 4,
  },
  recordingText: {
    color: colors.cyanPill,
    fontSize: 13,
    fontWeight: '700',
  },
  sendBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: colors.cyanPill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: colors.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachTrigger: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  attachTriggerActive: {
    backgroundColor: colors.blueDim,
  },
  attachMenuRow: {
    flexDirection: 'row',
    gap: 8,
  },
  attachMenuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.borderBlue,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  attachMenuText: {
    color: colors.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  attachPreviewRow: {
    gap: 8,
    paddingVertical: 2,
  },
  attachChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: 4,
    paddingRight: 6,
    maxWidth: 165,
  },
  attachThumb: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: colors.bgElevated,
  },
  attachFileIcon: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: colors.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachName: {
    color: colors.textPrimary,
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  attachRemoveBtn: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.bgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
