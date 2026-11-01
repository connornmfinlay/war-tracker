import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/ui/theme';

export default function WarMap() {
  return (
    <View style={styles.screen}>
      <Text style={styles.text}>The map is available in the iOS and Android app.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  text: { color: colors.muted },
});
