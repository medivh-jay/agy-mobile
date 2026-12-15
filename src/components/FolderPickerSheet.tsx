import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import BottomSheet, { BottomSheetBackdrop, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import {
  ArrowUp,
  Check,
  ChevronRight,
  Folder,
  FolderGit2,
  FolderPlus,
  X,
} from 'lucide-react-native';
import { RemoteDirEntry } from '../services/coderClient';
import { useAcp } from '../store/AcpContext';
import { colors, monoFont, radii, spacing } from '../theme/tokens';

export const FolderPickerSheet: React.FC = () => {
  const {
    isFolderPickerOpen,
    closeFolderPicker,
    browseRemoteDirectories,
    createRemoteFolder,
    selectFolderAsProject,
    showToast,
  } = useAcp();

  const sheetRef = useRef<BottomSheet>(null);
  const snapPoints = useMemo(() => ['76%', '92%'], []);

  const [currentPath, setCurrentPath] = useState('$HOME/projects');
  const [parentPath, setParentPath] = useState<string | null>(null);
  const [dirs, setDirs] = useState<RemoteDirEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const loadDir = useCallback(
    async (target?: string) => {
      setLoading(true);
      try {
        const res = await browseRemoteDirectories(target);
        setCurrentPath(res.currentPath);
        setParentPath(res.parentPath);
        setDirs(res.dirs);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '读取目录失败', 'danger');
      } finally {
        setLoading(false);
      }
    },
    [browseRemoteDirectories, showToast],
  );

  useEffect(() => {
    if (isFolderPickerOpen) {
      sheetRef.current?.snapToIndex(0);
      loadDir('$HOME/projects');
    } else {
      sheetRef.current?.close();
      setShowCreate(false);
      setNewFolderName('');
    }
  }, [isFolderPickerOpen, loadDir]);

  const handleCreateFolder = async () => {
    const clean = newFolderName.trim();
    if (!clean) return;
    try {
      const createdPath = await createRemoteFolder(currentPath, clean);
      setNewFolderName('');
      setShowCreate(false);
      await loadDir(createdPath);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '新建文件夹失败', 'danger');
    }
  };

  if (!isFolderPickerOpen) return null;

  return (
    <BottomSheet
      ref={sheetRef}
      index={0}
      snapPoints={snapPoints}
      enablePanDownToClose
      onClose={closeFolderPicker}
      backgroundStyle={styles.sheetBg}
      handleIndicatorStyle={styles.handle}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.65} />
      )}
    >
      <BottomSheetScrollView contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <FolderGit2 size={18} color={colors.cyanBright} />
            <View>
              <Text style={styles.title}>选择或新建项目文件夹</Text>
              <Text style={styles.sub}>浏览远端 Coder Workspace 目录</Text>
            </View>
          </View>
          <TouchableOpacity onPress={closeFolderPicker} style={styles.closeBtn}>
            <X size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Current Path Breadcrumb + Up / New Folder */}
        <View style={styles.pathBar}>
          <Text style={styles.pathText} numberOfLines={1}>
            {currentPath}
          </Text>
          <View style={styles.pathActions}>
            {parentPath && (
              <TouchableOpacity style={styles.smallBtn} onPress={() => loadDir(parentPath)}>
                <ArrowUp size={13} color={colors.textPrimary} />
                <Text style={styles.smallBtnText}>上级</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.smallBtn, styles.smallBtnCyan]}
              onPress={() => setShowCreate((v) => !v)}
            >
              <FolderPlus size={13} color={colors.cyanBright} />
              <Text style={[styles.smallBtnText, { color: colors.cyanBright }]}>新建文件夹</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Inline Create Folder Box */}
        {showCreate && (
          <View style={styles.createRow}>
            <TextInput
              style={styles.createInput}
              value={newFolderName}
              onChangeText={setNewFolderName}
              placeholder="输入新文件夹名称..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              onSubmitEditing={handleCreateFolder}
            />
            <TouchableOpacity style={styles.confirmBtn} onPress={handleCreateFolder}>
              <Check size={16} color={colors.textInverse} strokeWidth={2.8} />
            </TouchableOpacity>
          </View>
        )}

        {/* Select Current Directory CTA */}
        <TouchableOpacity
          style={styles.selectCurBtn}
          activeOpacity={0.85}
          onPress={() => selectFolderAsProject(currentPath)}
        >
          <Check size={16} color={colors.textInverse} strokeWidth={2.8} />
          <Text style={styles.selectCurText} numberOfLines={1}>
            选择当前目录作为项目
          </Text>
        </TouchableOpacity>

        {/* Directory List */}
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="small" color={colors.cyanBright} />
            <Text style={styles.loadingText}>正在读取远端目录...</Text>
          </View>
        ) : dirs.length === 0 ? (
          <View style={styles.loadingBox}>
            <Text style={styles.loadingText}>当前目录下没有子文件夹，可直接选择当前目录或新建文件夹。</Text>
          </View>
        ) : (
          <View style={styles.dirList}>
            {dirs.map((d) => (
              <View key={d.path} style={styles.dirRow}>
                <TouchableOpacity
                  style={styles.dirMain}
                  activeOpacity={0.78}
                  onPress={() => loadDir(d.path)}
                >
                  {d.isGit ? (
                    <FolderGit2 size={16} color={colors.emeraldGlow} />
                  ) : (
                    <Folder size={16} color={colors.cyanBright} />
                  )}
                  <Text style={styles.dirName} numberOfLines={1}>
                    {d.name}
                  </Text>
                  {d.isGit && (
                    <View style={styles.gitTag}>
                      <Text style={styles.gitTagText}>Git</Text>
                    </View>
                  )}
                  <ChevronRight size={15} color={colors.textMuted} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.pickDirBtn}
                  activeOpacity={0.8}
                  onPress={() => selectFolderAsProject(d.path)}
                >
                  <Text style={styles.pickDirText}>选中</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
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
    paddingBottom: 36,
    gap: 11,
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
    flex: 1,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  sub: {
    color: colors.textSecondary,
    fontSize: 11,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pathBar: {
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    gap: 8,
  },
  pathText: {
    color: colors.cyanBright,
    fontFamily: monoFont,
    fontSize: 11.5,
  },
  pathActions: {
    flexDirection: 'row',
    gap: 8,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.card,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  smallBtnCyan: {
    borderColor: colors.borderBlue,
    backgroundColor: colors.blueDim,
  },
  smallBtnText: {
    color: colors.textPrimary,
    fontSize: 11.5,
    fontWeight: '700',
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  createInput: {
    flex: 1,
    backgroundColor: colors.codeBg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    color: colors.textPrimary,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 13,
  },
  confirmBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.emerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectCurBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: colors.cyanPill,
    borderRadius: radii.md,
    paddingVertical: 11,
  },
  selectCurText: {
    color: colors.textInverse,
    fontSize: 13.5,
    fontWeight: '800',
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 20,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  dirList: {
    gap: 7,
  },
  dirRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 11,
    paddingRight: 8,
    paddingVertical: 8,
  },
  dirMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dirName: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  gitTag: {
    backgroundColor: colors.emeraldDim,
    borderRadius: radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  gitTagText: {
    color: colors.emeraldGlow,
    fontSize: 9.5,
    fontWeight: '700',
  },
  pickDirBtn: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pickDirText: {
    color: colors.cyanBright,
    fontSize: 11.5,
    fontWeight: '700',
  },
});
