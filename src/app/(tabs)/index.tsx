import { StyleSheet, Text, View } from 'react-native';

export default function ScannerScreen() {
    return (
        <View style={styles.container}>
            <Text style={styles.title}>Scanner de Code-Barres</Text>
            <Text style={styles.subtitle}>Dev 1: CameraView + OpenFoodFacts API</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F9FAFB' },
    title: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
    subtitle: { fontSize: 14, color: '#6B7280', marginTop: 6 },
});