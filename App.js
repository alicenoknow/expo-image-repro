import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

function Screen() {

  return (
    <View style={styles.container}>
      <Image
        source={require('./assets/repro_bg.png')}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition="top center"
      />
      <StatusBar style="light" />
    </View>
  );
}

export default function App() {
  return (
      <Screen />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'white',
  },
  text: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
});
