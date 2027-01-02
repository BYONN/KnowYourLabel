const API_KEY = process.env.EXPO_PUBLIC_SPOONACULAR_KEY;
const BASE_URL = 'https://api.spoonacular.com/mealplanner/generate';

export interface SpoonacularMeal {
  id: number;
  title: string;
  imageType: string;
  readyInMinutes: number;
  servings: number;
  sourceUrl: string;
}

export interface GeneratedMealPlan {
  meals: SpoonacularMeal[];
  nutrients: {
    calories: number;
    protein: number;
    fat: number;
    carbohydrates: number;
  };
}

export interface UserPrefs {
  gluten_free: number;
  low_sugar: number;
  high_protein: number;
  high_carbs: number;
  low_fat: number;
  target_calories: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isMeal(value: unknown): value is SpoonacularMeal {
  return (
    isRecord(value) &&
    typeof value.id === 'number' &&
    typeof value.title === 'string' &&
    typeof value.imageType === 'string' &&
    typeof value.readyInMinutes === 'number' &&
    typeof value.servings === 'number' &&
    typeof value.sourceUrl === 'string'
  );
}

function isGeneratedMealPlan(value: unknown): value is GeneratedMealPlan {
  if (!isRecord(value) || !Array.isArray(value.meals) || !isRecord(value.nutrients)) {
    return false;
  }

  const { calories, protein, fat, carbohydrates } = value.nutrients;
  return (
    value.meals.length >= 3 &&
    value.meals.every(isMeal) &&
    typeof calories === 'number' &&
    typeof protein === 'number' &&
    typeof fat === 'number' &&
    typeof carbohydrates === 'number'
  );
}

export async function generateDailyMealPlan(prefs: UserPrefs): Promise<GeneratedMealPlan> {
  if (!API_KEY) {
    throw new Error('Missing EXPO_PUBLIC_SPOONACULAR_KEY in .env');
  }

  const targetCalories =
    Number.isFinite(prefs.target_calories) && prefs.target_calories > 0
      ? prefs.target_calories
      : 2000;
  const params = new URLSearchParams({
    timeFrame: 'day',
    targetCalories: String(targetCalories),
    apiKey: API_KEY,
  });

  if (prefs.gluten_free === 1) {
    params.append('diet', 'gluten free');
  }

  const response = await fetch(`${BASE_URL}?${params.toString()}`);
  if (!response.ok) {
    throw new Error(`Spoonacular API error: ${response.status}`);
  }

  const data: unknown = await response.json();
  if (!isGeneratedMealPlan(data)) {
    throw new Error('Spoonacular returned an invalid meal plan.');
  }

  return { ...data, meals: data.meals.slice(0, 3) };
}

export function getMealImageUrl(recipeId: number, imageType = 'jpg'): string {
  return `https://img.spoonacular.com/recipes/${recipeId}-556x370.${imageType}`;
}
