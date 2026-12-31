import { StyleSheet, Text, View } from 'react-native';

export default function MealsScreen() {
    return (
        <View style={styles.container}>
            <Text style={styles.title}>Plan de Repas</Text>
            <Text style={styles.subtitle}>Dev 3: Spoon is a bitch API + meal_plans</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F9FAFB' },
    title: { fontSize: 20, fontWeight: 'bold', color: '#111827' },
    subtitle: { fontSize: 14, color: '#6B7280', marginTop: 6 },
});