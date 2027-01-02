import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { getDatabase } from '../../services/database';

interface UserPreferencesRow {
  id: number;
  display_name: string | null;
  biometric_enabled: number;
  gluten_free: number;
  low_sugar: number;
  high_protein: number;
  high_carbs: number;
  low_fat: number;
  target_calories: number | null;
}

const PRIMARY_COLOR = '#10B981';

interface PreferenceSwitchRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  description: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  showDivider?: boolean;
}

function PreferenceSwitchRow({
  icon,
  label,
  description,
  value,
  onValueChange,
  showDivider = false,
}: PreferenceSwitchRowProps) {
  return (
    <View style={[styles.switchRow, showDivider && styles.rowDivider]}>
      <View style={styles.switchIconWrap}>
        <Ionicons
          name={icon}
          size={20}
          color={(value ? PRIMARY_COLOR : '#6B7280') as string}
        />
      </View>
      <View style={styles.switchTextWrap}>
        <Text style={styles.switchLabel}>{label}</Text>
        <Text style={styles.switchDescription}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#D1D5DB', true: '#A7F3D0' }}
        thumbColor={value ? PRIMARY_COLOR : '#F3F4F6'}
        ios_backgroundColor="#D1D5DB"
      />
    </View>
  );
}

export default function ProfileScreen() {
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const [displayName, setDisplayName] = useState<string>('Utilisateur');
  const [biometricEnabled, setBiometricEnabled] = useState<boolean>(false);
  const [glutenFree, setGlutenFree] = useState<boolean>(false);
  const [lowSugar, setLowSugar] = useState<boolean>(false);
  const [highProtein, setHighProtein] = useState<boolean>(false);
  const [highCarbs, setHighCarbs] = useState<boolean>(false);
  const [lowFat, setLowFat] = useState<boolean>(false);
  const [targetCalories, setTargetCalories] = useState<string>('2000');

  useEffect(() => {
    let isActive = true;

    async function loadPreferences() {
      try {
        const db = await getDatabase();
        const row = await db.getFirstAsync<UserPreferencesRow>(
          'SELECT * FROM user_preferences WHERE id = 1'
        );

        if (!isActive || !row) return;

        setDisplayName(row.display_name ?? 'Utilisateur');
        setBiometricEnabled(Boolean(row.biometric_enabled));
        setGlutenFree(Boolean(row.gluten_free));
        setLowSugar(Boolean(row.low_sugar));
        setHighProtein(Boolean(row.high_protein));
        setHighCarbs(Boolean(row.high_carbs));
        setLowFat(Boolean(row.low_fat));
        setTargetCalories(String(row.target_calories ?? 2000));
      } catch (error) {
        console.error('Erreur lors du chargement des préférences :', error);
        if (isActive) {
          Alert.alert(
            'Erreur',
            'Impossible de charger vos préférences nutritionnelles.'
          );
        }
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    loadPreferences();

    return () => {
      isActive = false;
    };
  }, []);

  async function handleSave() {
    const trimmedName = displayName.trim() || 'Utilisateur';
    const parsedCalories = parseInt(targetCalories.replace(/[^0-9]/g, ''), 10);

    if (Number.isNaN(parsedCalories) || parsedCalories <= 0) {
      Alert.alert(
        'Valeur invalide',
        'Veuillez saisir un objectif calorique journalier valide (nombre entier supérieur à 0).'
      );
      return;
    }

    setSaving(true);
    try {
      const db = await getDatabase();
      await db.runAsync(
        `UPDATE user_preferences
         SET display_name = ?,
             biometric_enabled = ?,
             gluten_free = ?,
             low_sugar = ?,
             high_protein = ?,
             high_carbs = ?,
             low_fat = ?,
             target_calories = ?
         WHERE id = 1`,
        [
          trimmedName,
          biometricEnabled ? 1 : 0,
          glutenFree ? 1 : 0,
          lowSugar ? 1 : 0,
          highProtein ? 1 : 0,
          highCarbs ? 1 : 0,
          lowFat ? 1 : 0,
          parsedCalories,
        ]
      );

      setDisplayName(trimmedName);
      setTargetCalories(String(parsedCalories));

      Alert.alert(
        'Profil enregistré',
        'Vos préférences nutritionnelles ont bien été mises à jour.'
      );
    } catch (error) {
      console.error('Erreur lors de la sauvegarde des préférences :', error);
      Alert.alert(
        'Erreur',
        "Une erreur est survenue lors de l'enregistrement de votre profil."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={PRIMARY_COLOR} />
        <Text style={styles.loadingText}>Chargement de votre profil...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={32} color={'#FFFFFF' as string} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.headerName} numberOfLines={1}>
              {displayName.trim() || 'Utilisateur'}
            </Text>
            <Text style={styles.headerSubtitle}>
              Objectif : {targetCalories || '2000'} kcal / jour
            </Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Informations personnelles</Text>
        <View style={styles.card}>
          <Text style={styles.inputLabel}>Nom d&apos;utilisateur</Text>
          <View style={styles.inputContainer}>
            <Ionicons
              name="person-outline"
              size={20}
              color={'#6B7280' as string}
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.textInput}
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Votre nom"
              placeholderTextColor="#9CA3AF"
              autoCorrect={false}
              returnKeyType="done"
            />
          </View>
        </View>

        <Text style={styles.sectionTitle}>Sécurité</Text>
        <View style={styles.card}>
          <PreferenceSwitchRow
            icon="finger-print-outline"
            label="Verrouillage biométrique"
            description="Protéger l'accès avec Face ID ou empreinte"
            value={biometricEnabled}
            onValueChange={setBiometricEnabled}
          />
        </View>

        <Text style={styles.sectionTitle}>Préférences alimentaires</Text>
        <View style={styles.card}>
          <PreferenceSwitchRow
            icon="leaf-outline"
            label="Sans gluten"
            description="Éviter les produits contenant du gluten"
            value={glutenFree}
            onValueChange={setGlutenFree}
            showDivider
          />
          <PreferenceSwitchRow
            icon="cube-outline"
            label="Faible en sucres"
            description="Privilégier les aliments peu sucrés"
            value={lowSugar}
            onValueChange={setLowSugar}
            showDivider
          />
          <PreferenceSwitchRow
            icon="barbell-outline"
            label="Riche en protéines"
            description="Favoriser un apport élevé en protéines"
            value={highProtein}
            onValueChange={setHighProtein}
            showDivider
          />
          <PreferenceSwitchRow
            icon="flash-outline"
            label="Riche en glucides"
            description="Adapté aux besoins énergétiques élevés"
            value={highCarbs}
            onValueChange={setHighCarbs}
            showDivider
          />
          <PreferenceSwitchRow
            icon="water-outline"
            label="Faible en lipides"
            description="Limiter les matières grasses saturées"
            value={lowFat}
            onValueChange={setLowFat}
          />
        </View>

        <Text style={styles.sectionTitle}>Objectif calorique</Text>
        <View style={styles.card}>
          <Text style={styles.inputLabel}>Calories journalières cibles</Text>
          <View style={styles.inputContainer}>
            <Ionicons
              name="flame-outline"
              size={20}
              color={PRIMARY_COLOR as string}
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.textInput}
              value={targetCalories}
              onChangeText={(text) => setTargetCalories(text.replace(/[^0-9]/g, ''))}
              placeholder="2000"
              placeholderTextColor="#9CA3AF"
              keyboardType="numeric"
              maxLength={5}
              returnKeyType="done"
            />
            <Text style={styles.inputUnit}>kcal / jour</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.saveButton, saving && styles.saveButtonDisabled]}
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Ionicons
                name="checkmark-circle-outline"
                size={22}
                color={'#FFFFFF' as string}
              />
              <Text style={styles.saveButtonText}>Enregistrer</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 36,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: '#6B7280',
  },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: PRIMARY_COLOR,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  inputIcon: {
    marginRight: 8,
  },
  textInput: {
    flex: 1,
    fontSize: 16,
    color: '#111827',
    paddingVertical: 12,
  },
  inputUnit: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
    marginLeft: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  rowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  switchIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  switchTextWrap: {
    flex: 1,
    marginRight: 8,
  },
  switchLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  switchDescription: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  saveButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 14,
    paddingVertical: 15,
    marginTop: 4,
    shadowColor: PRIMARY_COLOR,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
