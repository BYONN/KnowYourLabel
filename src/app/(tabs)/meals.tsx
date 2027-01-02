import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { getDatabase } from '../../services/database';
import {
  generateDailyMealPlan,
  getMealImageUrl,
  type UserPrefs,
} from '../../services/spoonacular';

interface SavedMeal {
  id: number;
  meal_type: string;
  recipe_id: number;
  title: string;
  image_url: string | null;
  ready_in_minutes: number | null;
  calories: number | null;
}

const MEAL_LABELS = ['Breakfast', 'Lunch', 'Dinner'];
const MEAL_DISPLAY: Record<string, string> = {
  Breakfast: 'Petit-déjeuner',
  Lunch: 'Déjeuner',
  Dinner: 'Dîner',
};

const DEFAULT_PREFS: UserPrefs = {
  gluten_free: 0,
  low_sugar: 0,
  high_protein: 0,
  high_carbs: 0,
  low_fat: 0,
  target_calories: 2000,
};

export default function MealsScreen() {
  const [meals, setMeals] = useState<SavedMeal[]>([]);
  const [loading, setLoading] = useState(false);

  const loadSavedMeals = useCallback(async () => {
    try {
      const db = await getDatabase();
      const rows = await db.getAllAsync<SavedMeal>(
        'SELECT * FROM meal_plans ORDER BY id ASC'
      );
      setMeals(rows);
    } catch (error) {
      console.error('Failed to load meal plans:', error);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSavedMeals();
    }, [loadSavedMeals])
  );

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const db = await getDatabase();
      const prefs = await db.getFirstAsync<UserPrefs>(
        'SELECT * FROM user_preferences WHERE id = 1'
      );
      const plan = await generateDailyMealPlan(prefs ?? DEFAULT_PREFS);
      const caloriesPerMeal = Math.round(plan.nutrients.calories / 3);

      await db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM meal_plans');

        for (const [index, meal] of plan.meals.entries()) {
          await db.runAsync(
            `INSERT INTO meal_plans (meal_type, recipe_id, title, image_url, ready_in_minutes, calories)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              MEAL_LABELS[index],
              meal.id,
              meal.title,
              getMealImageUrl(meal.id, meal.imageType),
              meal.readyInMinutes,
              caloriesPerMeal,
            ]
          );
        }
      });

      await loadSavedMeals();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Impossible de générer le plan de repas. Vérifiez votre connexion.';
      Alert.alert('Erreur', message);
    } finally {
      setLoading(false);
    }
  };

  const renderMeal = ({ item }: { item: SavedMeal }) => (
    <Pressable
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={`Ouvrir la recette ${item.title}`}
      onPress={() =>
        Linking.openURL(
          `https://spoonacular.com/recipes/${encodeURIComponent(item.title)}-${item.recipe_id}`
        )
      }
    >
      <Image source={{ uri: item.image_url ?? undefined }} style={styles.image} />
      <View style={styles.cardBody}>
        <Text style={styles.badge}>{MEAL_DISPLAY[item.meal_type] ?? item.meal_type}</Text>
        <Text style={styles.mealTitle}>{item.title}</Text>
        <Text style={styles.meta}>
          {'⏱ '}
          {item.ready_in_minutes ?? '—'} min {' • 🔥 ~'}
          {Math.round(item.calories ?? 0)} kcal
        </Text>
      </View>
    </Pressable>
  );

  return (
    <View style={styles.container}>
      <Pressable
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={handleGenerate}
        disabled={loading}
        accessibilityRole="button"
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.buttonText}>Générer mon menu du jour</Text>
        )}
      </Pressable>

      <FlatList
        data={meals}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderMeal}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            Aucun menu enregistré. Appuyez sur le bouton ci-dessus pour générer votre plan de repas.
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB', padding: 16 },
  button: {
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 16,
  },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 },
  list: { paddingBottom: 24 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  image: { width: '100%', height: 150, backgroundColor: '#E5E7EB' },
  cardBody: { padding: 12 },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#D1FAE5',
    color: '#065F46',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  mealTitle: { fontSize: 16, fontWeight: 'bold', color: '#111827', marginBottom: 4 },
  meta: { fontSize: 13, color: '#6B7280' },
  emptyText: { textAlign: 'center', color: '#6B7280', marginTop: 40, fontSize: 14 },
});