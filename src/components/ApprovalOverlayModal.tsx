import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { useAcp } from '../store/AcpContext';
import { spacing } from '../theme/tokens';
import { SwipeApprovalCard } from './SwipeApprovalCard';

export const ApprovalOverlayModal: React.FC = () => {
  const { pendingApprovals, resolveApproval, setInspectApproval } = useAcp();
  const current = pendingApprovals[0] ?? null;

  return (
    <Modal
      visible={Boolean(current)}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => undefined}
    >
      <View style={styles.overlay}>
        {current && (
          <View style={styles.cardWrap}>
            <SwipeApprovalCard
              request={current}
              queueIndex={0}
              queueTotal={pendingApprovals.length}
              onApprove={() => resolveApproval(current.id, 'approved')}
              onDeny={() => resolveApproval(current.id, 'denied')}
              onFork={() => resolveApproval(current.id, 'forked')}
              onInspect={() => setInspectApproval(current)}
            />
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(5, 8, 15, 0.72)',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingBottom: 28,
  },
  cardWrap: {
    width: '100%',
  },
});
