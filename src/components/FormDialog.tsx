import { type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
} from "react-native";

import { useTheme } from "../theme/ThemeProvider";

interface FormDialogProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A small form over the dimmed screen. It moves up clear of the keyboard, and
 * scrolls when a short phone leaves it too little room, so its buttons can
 * always be reached while typing.
 */
export const FormDialog = ({ visible, title, onClose, children }: FormDialogProps) => {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.backdrop, { backgroundColor: colors.modalBackdrop }]}
        // Android shrinks the window itself.
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={[styles.card, { backgroundColor: colors.card }]}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  card: {
    flexGrow: 0,
    flexShrink: 1,
    width: "100%",
    maxWidth: 420,
    marginVertical: 16,
    borderRadius: 12,
  },
  content: {
    padding: 16,
  },
  title: {
    marginBottom: 10,
    fontSize: 18,
    fontWeight: "800",
  },
});
