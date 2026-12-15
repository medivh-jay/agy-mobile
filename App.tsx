import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AgentDetailSheet } from './src/components/AgentDetailSheet';
import { ApprovalOverlayModal } from './src/components/ApprovalOverlayModal';
import { BottomNavBar } from './src/components/BottomNavBar';
import { CoderPluginSheet } from './src/components/CoderPluginSheet';
import { ConversationListSheet } from './src/components/ConversationListSheet';
import { FolderPickerSheet } from './src/components/FolderPickerSheet';
import { InspectParamsSheet } from './src/components/InspectParamsSheet';
import { ModelConfigSheet } from './src/components/ModelConfigSheet';
import { SwarmAssemblySheet } from './src/components/SwarmAssemblySheet';
import { ToastBanner } from './src/components/ToastBanner';
import { TopStatusBar } from './src/components/TopStatusBar';
import { HubScreen } from './src/screens/HubScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { StreamScreen } from './src/screens/StreamScreen';
import { ToolsScreen } from './src/screens/ToolsScreen';
import { WorkspacePanelScreen } from './src/screens/WorkspacePanelScreen';
import { AcpProvider, useAcp } from './src/store/AcpContext';
import { colors } from './src/theme/tokens';

const MainShell: React.FC = () => {
  const { activeTab } = useAcp();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEv, () => setKeyboardVisible(true));
    const s2 = Keyboard.addListener(hideEv, () => setKeyboardVisible(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <TopStatusBar />

      <View style={styles.screenHost}>
        {activeTab === 'hub' && <HubScreen />}
        {activeTab === 'stream' && <StreamScreen />}
        {activeTab === 'panel' && <WorkspacePanelScreen />}
        {activeTab === 'tools' && <ToolsScreen />}
        {activeTab === 'settings' && <SettingsScreen />}
      </View>

      {!keyboardVisible && <BottomNavBar />}

      {/* Global Bottom Sheets & Modals */}
      <ApprovalOverlayModal />
      <AgentDetailSheet />
      <SwarmAssemblySheet />
      <CoderPluginSheet />
      <ConversationListSheet />
      <FolderPickerSheet />
      <ModelConfigSheet />
      <InspectParamsSheet />
      <ToastBanner />
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AcpProvider>
          <MainShell />
        </AcpProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  safeArea: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  screenHost: {
    flex: 1,
  },
});
