import { StatusBar } from 'expo-status-bar';
import { StyleSheet,
} from 'react-native';
import { AppText, AppView } from '@/components/ui';

export default function App() {
  return (
    <AppView style={styles.container}>
      <AppText>Open up App.tsx to start working on your app!</AppText>
      <StatusBar style="auto" />
    </AppView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
