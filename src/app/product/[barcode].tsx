import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import {
    getScanByBarcode,
    getUserPreferences,
    saveScanToHistory,
    toggleFavoriteByBarcode,
    type UserPreferences,
} from '@/services/database';
import {
    evaluateNutritionAlerts,
    fetchProductByBarcode,
    getNovaInfo,
    getNutritionVerdict,
    OpenFoodFactsError,
    productFromHistoryItem,
    type NutriScoreGrade,
    type NutritionAlert,
    type ProductDetails,
} from '@/services/openFoodFacts';

const NUTRISCORE_GRADES: { grade: Exclude<NutriScoreGrade, 'unknown'>; color: string }[] = [
    { grade: 'a', color: '#038141' },
    { grade: 'b', color: '#85BB2F' },
    { grade: 'c', color: '#FECB02' },
    { grade: 'd', color: '#EE8100' },
    { grade: 'e', color: '#E63E11' },
];

type LoadState =
    | { status: 'loading' }
    | { status: 'not_found' }
    | { status: 'error'; message: string }
    | {
          status: 'ready';
          product: ProductDetails;
          preferences: UserPreferences | null;
          isFavorite: boolean;
          isOfflineFallback: boolean;
          savedToHistory: boolean;
      };

function formatGrams(value: number | null, unit = 'g'): string {
    if (value === null) {
        return 'N/D';
    }
    return `${value} ${unit}`;
}

export default function ProductDetailScreen() {
    const params = useLocalSearchParams<{ barcode?: string | string[] }>();
    const rawBarcode = Array.isArray(params.barcode) ? params.barcode[0] : params.barcode;
    const barcode = rawBarcode?.trim() ?? '';

    const [state, setState] = useState<LoadState>(() =>
        barcode ? { status: 'loading' } : { status: 'not_found' }
    );
    const [retryCount, setRetryCount] = useState(0);
    const [togglingFavorite, setTogglingFavorite] = useState(false);

    useEffect(() => {
        if (!barcode) {
            return;
        }

        let cancelled = false;

        async function run() {
            try {
                const [product, preferences] = await Promise.all([
                    fetchProductByBarcode(barcode),
                    getUserPreferences().catch(() => null),
                ]);

                if (cancelled) return;

                if (!product) {
                    setState({ status: 'not_found' });
                    return;
                }

                let savedRow = null;
                try {
                    savedRow = await saveScanToHistory({
                        barcode: product.barcode,
                        name: product.name,
                        brand: product.brand,
                        image_url: product.thumbnailUrl ?? product.imageUrl,
                        nutriscore: product.nutriscore,
                        nova_group: product.novaGroup,
                        sugars_100g: product.nutriments.sugars100g,
                        salt_100g: product.nutriments.salt100g,
                        saturated_fat_100g: product.nutriments.saturatedFat100g,
                    });
                } catch (dbErr) {
                    console.error('Failed to save scan history:', dbErr);
                }

                if (cancelled) return;

                setState({
                    status: 'ready',
                    product,
                    preferences,
                    isFavorite: savedRow?.is_favorite === 1,
                    isOfflineFallback: false,
                    savedToHistory: savedRow !== null,
                });
            } catch (error) {
                try {
                    const [cached, preferences] = await Promise.all([
                        getScanByBarcode(barcode),
                        getUserPreferences().catch(() => null),
                    ]);

                    if (cancelled) return;

                    if (cached) {
                        setState({
                            status: 'ready',
                            product: productFromHistoryItem(cached),
                            preferences,
                            isFavorite: cached.is_favorite === 1,
                            isOfflineFallback: true,
                            savedToHistory: true,
                        });
                        return;
                    }
                } catch (cacheErr) {
                    console.error('Failed to read local cache:', cacheErr);
                }

                if (cancelled) return;

                const message =
                    error instanceof OpenFoodFactsError
                        ? error.message
                        : 'Une erreur est survenue lors du chargement du produit.';
                setState({ status: 'error', message });
            }
        }

        void run();

        return () => {
            cancelled = true;
        };
    }, [barcode, retryCount]);

    const handleRetry = useCallback(() => {
        setState({ status: 'loading' });
        setRetryCount((prev) => prev + 1);
    }, []);

    const handleToggleFavorite = useCallback(async () => {
        if (state.status !== 'ready' || togglingFavorite) {
            return;
        }

        setTogglingFavorite(true);
        try {
            const nextFavorite = await toggleFavoriteByBarcode(state.product.barcode);
            setState((prev) =>
                prev.status === 'ready' ? { ...prev, isFavorite: nextFavorite } : prev
            );
        } catch (err) {
            console.error('Failed to toggle favorite:', err);
        } finally {
            setTogglingFavorite(false);
        }
    }, [state, togglingFavorite]);

    if (state.status === 'loading') {
        return (
            <View style={styles.centeredContainer}>
                <ActivityIndicator size="large" color="#10B981" />
                <Text style={styles.loadingTitle}>Analyse du produit…</Text>
                <Text style={styles.loadingSubtitle}>Code-barres : {barcode}</Text>
            </View>
        );
    }

    if (state.status === 'not_found') {
        return (
            <View style={styles.centeredContainer}>
                <View style={[styles.statusIconWrap, { backgroundColor: '#FEF3C7' }]}>
                    <Ionicons name="help-circle-outline" size={44} color="#D97706" />
                </View>
                <Text style={styles.stateTitle}>Produit introuvable</Text>
                <Text style={styles.stateSubtitle}>
                    Aucun produit correspondant au code-barres « {barcode} » n’a été trouvé dans la
                    base OpenFoodFacts.
                </Text>
                <Pressable
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.buttonPressed]}
                    onPress={() => router.back()}
                >
                    <Ionicons name="barcode-outline" size={20} color="#FFFFFF" />
                    <Text style={styles.primaryButtonText}>Scanner un autre produit</Text>
                </Pressable>
            </View>
        );
    }

    if (state.status === 'error') {
        return (
            <View style={styles.centeredContainer}>
                <View style={[styles.statusIconWrap, { backgroundColor: '#FEE2E2' }]}>
                    <Ionicons name="cloud-offline-outline" size={42} color="#DC2626" />
                </View>
                <Text style={styles.stateTitle}>Erreur de connexion</Text>
                <Text style={styles.stateSubtitle}>{state.message}</Text>
                <Pressable
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.buttonPressed]}
                    onPress={handleRetry}
                >
                    <Ionicons name="refresh" size={20} color="#FFFFFF" />
                    <Text style={styles.primaryButtonText}>Réessayer</Text>
                </Pressable>
                <Pressable
                    style={({ pressed }) => [
                        styles.secondaryButton,
                        pressed && styles.buttonPressed,
                    ]}
                    onPress={() => router.back()}
                >
                    <Text style={styles.secondaryButtonText}>Retour au scanner</Text>
                </Pressable>
            </View>
        );
    }

    const { product, preferences, isFavorite, isOfflineFallback, savedToHistory } = state;
    const verdict = getNutritionVerdict(product.nutriscore);
    const nova = getNovaInfo(product.novaGroup);
    const { generalAlerts, profileAlerts } = evaluateNutritionAlerts(product, preferences);
    const { nutriments } = product;

    return (
        <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
        >
            {isOfflineFallback && (
                <View style={styles.offlineBanner}>
                    <Ionicons name="cloud-offline-outline" size={18} color="#92400E" />
                    <Text style={styles.offlineBannerText}>
                        Mode hors-ligne — informations chargées depuis votre historique local.
                    </Text>
                </View>
            )}

            {/* Header card: product photo, name, brand, favorite */}
            <View style={styles.card}>
                <View style={styles.headerRow}>
                    <View style={styles.imageWrapper}>
                        {product.imageUrl ? (
                            <Image
                                source={{ uri: product.imageUrl }}
                                style={styles.productImage}
                                contentFit="contain"
                                transition={200}
                            />
                        ) : (
                            <Ionicons name="fast-food-outline" size={40} color="#9CA3AF" />
                        )}
                    </View>

                    <View style={styles.headerMeta}>
                        <Text style={styles.productName}>{product.name}</Text>
                        {product.brand ? (
                            <Text style={styles.productBrand}>{product.brand}</Text>
                        ) : null}
                        <View style={styles.metaPillsRow}>
                            {product.quantity ? (
                                <View style={styles.metaChip}>
                                    <Text style={styles.metaChipText}>{product.quantity}</Text>
                                </View>
                            ) : null}
                            <View style={styles.metaChip}>
                                <Ionicons name="barcode-outline" size={13} color="#6B7280" />
                                <Text style={styles.metaChipText}>{product.barcode}</Text>
                            </View>
                        </View>
                    </View>

                    {savedToHistory && (
                        <Pressable
                            style={({ pressed }) => [
                                styles.favoriteButton,
                                isFavorite && styles.favoriteButtonActive,
                                pressed && styles.buttonPressed,
                            ]}
                            onPress={handleToggleFavorite}
                            disabled={togglingFavorite}
                            accessibilityLabel={
                                isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'
                            }
                        >
                            <Ionicons
                                name={isFavorite ? 'heart' : 'heart-outline'}
                                size={22}
                                color={isFavorite ? '#EF4444' : '#6B7280'}
                            />
                        </Pressable>
                    )}
                </View>

                {savedToHistory && !isOfflineFallback && (
                    <View style={styles.savedRow}>
                        <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                        <Text style={styles.savedText}>Enregistré dans votre historique</Text>
                    </View>
                )}
            </View>

            {/* Verdict banner */}
            <View
                style={[
                    styles.verdictCard,
                    {
                        backgroundColor: verdict.backgroundColor,
                        borderColor: verdict.borderColor,
                    },
                ]}
            >
                <Ionicons
                    name={
                        verdict.level === 'recommended'
                            ? 'checkmark-circle'
                            : verdict.level === 'moderate'
                              ? 'alert-circle'
                              : verdict.level === 'not_recommended'
                                ? 'close-circle'
                                : 'information-circle'
                    }
                    size={28}
                    color={verdict.color}
                />
                <View style={styles.verdictTextWrap}>
                    <Text style={[styles.verdictTitle, { color: verdict.color }]}>
                        {verdict.title}
                    </Text>
                    <Text style={styles.verdictSubtitle}>{verdict.subtitle}</Text>
                </View>
            </View>

            {/* Scores card: Nutri-Score + NOVA */}
            <View style={styles.card}>
                <Text style={styles.sectionTitle}>Scores nutritionnels</Text>

                <Text style={styles.scoreLabel}>Nutri-Score</Text>
                <View style={styles.nutriscoreRow}>
                    {NUTRISCORE_GRADES.map(({ grade, color }) => {
                        const isActive = product.nutriscore === grade;
                        return (
                            <View
                                key={grade}
                                style={[
                                    styles.nutriscoreTile,
                                    { backgroundColor: color },
                                    isActive
                                        ? styles.nutriscoreTileActive
                                        : styles.nutriscoreTileInactive,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.nutriscoreLetter,
                                        isActive && styles.nutriscoreLetterActive,
                                    ]}
                                >
                                    {grade.toUpperCase()}
                                </Text>
                            </View>
                        );
                    })}
                </View>
                {product.nutriscore === 'unknown' && (
                    <Text style={styles.unknownScoreNote}>
                        Nutri-Score non communiqué pour ce produit.
                    </Text>
                )}

                <View style={styles.divider} />

                <View style={styles.novaRow}>
                    <View style={[styles.novaBadge, { backgroundColor: nova.color }]}>
                        <Text style={styles.novaBadgeText}>{nova.label}</Text>
                    </View>
                    <View style={styles.novaTextWrap}>
                        <Text style={styles.novaTitle}>Degré de transformation</Text>
                        <Text style={styles.novaDescription}>{nova.description}</Text>
                    </View>
                </View>
            </View>

            {/* Personalized profile alerts */}
            {profileAlerts.length > 0 && (
                <View style={styles.card}>
                    <View style={styles.sectionHeaderRow}>
                        <Ionicons name="person-circle-outline" size={20} color="#10B981" />
                        <Text style={styles.sectionTitleInline}>
                            Selon votre profil nutritionnel
                        </Text>
                    </View>
                    <View style={styles.alertsList}>
                        {profileAlerts.map((alert) => (
                            <AlertRow key={alert.id} alert={alert} />
                        ))}
                    </View>
                </View>
            )}

            {/* General vigilance alerts */}
            {generalAlerts.length > 0 && (
                <View style={styles.card}>
                    <View style={styles.sectionHeaderRow}>
                        <Ionicons name="warning-outline" size={20} color="#D97706" />
                        <Text style={styles.sectionTitleInline}>Points de vigilance</Text>
                    </View>
                    <View style={styles.alertsList}>
                        {generalAlerts.map((alert) => (
                            <AlertRow key={alert.id} alert={alert} />
                        ))}
                    </View>
                </View>
            )}

            {/* Nutrition values per 100g */}
            <View style={styles.card}>
                <Text style={styles.sectionTitle}>Valeurs nutritionnelles (pour 100 g)</Text>

                <NutrientRow
                    label="Énergie"
                    value={formatGrams(nutriments.energyKcal100g, 'kcal')}
                />
                <NutrientRow
                    label="Matières grasses"
                    value={formatGrams(nutriments.fat100g)}
                    level={
                        nutriments.fat100g === null
                            ? undefined
                            : nutriments.fat100g > 17.5
                              ? 'high'
                              : nutriments.fat100g <= 3
                                ? 'low'
                                : 'moderate'
                    }
                />
                <NutrientRow
                    label="dont acides gras saturés"
                    value={formatGrams(nutriments.saturatedFat100g)}
                    indented
                    level={
                        nutriments.saturatedFat100g === null
                            ? undefined
                            : nutriments.saturatedFat100g > 5
                              ? 'high'
                              : nutriments.saturatedFat100g <= 1.5
                                ? 'low'
                                : 'moderate'
                    }
                />
                <NutrientRow
                    label="Glucides"
                    value={formatGrams(nutriments.carbohydrates100g)}
                />
                <NutrientRow
                    label="dont sucres"
                    value={formatGrams(nutriments.sugars100g)}
                    indented
                    level={
                        nutriments.sugars100g === null
                            ? undefined
                            : nutriments.sugars100g > 15
                              ? 'high'
                              : nutriments.sugars100g <= 5
                                ? 'low'
                                : 'moderate'
                    }
                />
                <NutrientRow
                    label="Fibres alimentaires"
                    value={formatGrams(nutriments.fiber100g)}
                />
                <NutrientRow
                    label="Protéines"
                    value={formatGrams(nutriments.proteins100g)}
                />
                <NutrientRow
                    label="Sel"
                    value={formatGrams(nutriments.salt100g)}
                    isLast
                    level={
                        nutriments.salt100g === null
                            ? undefined
                            : nutriments.salt100g > 1.5
                              ? 'high'
                              : nutriments.salt100g <= 0.3
                                ? 'low'
                                : 'moderate'
                    }
                />
            </View>

            {/* Ingredients */}
            {product.ingredientsText ? (
                <View style={styles.card}>
                    <Text style={styles.sectionTitle}>Ingrédients</Text>
                    <Text style={styles.ingredientsText}>{product.ingredientsText}</Text>
                </View>
            ) : null}

            {/* Bottom action */}
            <Pressable
                style={({ pressed }) => [
                    styles.primaryButton,
                    styles.bottomScanButton,
                    pressed && styles.buttonPressed,
                ]}
                onPress={() => router.back()}
            >
                <Ionicons name="barcode-outline" size={20} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>Scanner un autre produit</Text>
            </Pressable>
        </ScrollView>
    );
}

function AlertRow({ alert }: { alert: NutritionAlert }) {
    const palette =
        alert.severity === 'danger'
            ? { bg: '#FEF2F2', border: '#FECACA', icon: '#DC2626', iconName: 'alert-circle' as const }
            : alert.severity === 'warning'
              ? { bg: '#FFFBEB', border: '#FDE68A', icon: '#D97706', iconName: 'warning' as const }
              : {
                    bg: '#ECFDF5',
                    border: '#A7F3D0',
                    icon: '#059669',
                    iconName: 'checkmark-circle' as const,
                };

    return (
        <View
            style={[
                styles.alertRow,
                { backgroundColor: palette.bg, borderColor: palette.border },
            ]}
        >
            <Ionicons name={palette.iconName} size={20} color={palette.icon} />
            <View style={styles.alertRowText}>
                <Text style={[styles.alertLabel, { color: palette.icon }]}>{alert.label}</Text>
                <Text style={styles.alertDetail}>{alert.detail}</Text>
            </View>
        </View>
    );
}

function NutrientRow({
    label,
    value,
    indented = false,
    isLast = false,
    level,
}: {
    label: string;
    value: string;
    indented?: boolean;
    isLast?: boolean;
    level?: 'low' | 'moderate' | 'high';
}) {
    const dotColor =
        level === 'high'
            ? '#EF4444'
            : level === 'moderate'
              ? '#F59E0B'
              : level === 'low'
                ? '#10B981'
                : null;

    return (
        <View style={[styles.nutrientRow, !isLast && styles.nutrientRowBorder]}>
            <Text style={[styles.nutrientLabel, indented && styles.nutrientLabelIndented]}>
                {label}
            </Text>
            <View style={styles.nutrientValueWrap}>
                {dotColor ? <View style={[styles.levelDot, { backgroundColor: dotColor }]} /> : null}
                <Text style={styles.nutrientValue}>{value}</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    scrollView: {
        flex: 1,
        backgroundColor: '#F9FAFB',
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 36,
        gap: 14,
    },
    centeredContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F9FAFB',
        padding: 28,
    },
    loadingTitle: {
        marginTop: 14,
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
    },
    loadingSubtitle: {
        marginTop: 6,
        fontSize: 14,
        color: '#6B7280',
    },
    statusIconWrap: {
        width: 82,
        height: 82,
        borderRadius: 41,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 18,
    },
    stateTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#111827',
        textAlign: 'center',
    },
    stateSubtitle: {
        fontSize: 14,
        color: '#6B7280',
        textAlign: 'center',
        marginTop: 8,
        marginBottom: 24,
        lineHeight: 21,
    },
    offlineBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 12,
        padding: 12,
    },
    offlineBannerText: {
        flex: 1,
        fontSize: 13,
        color: '#92400E',
        fontWeight: '500',
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        shadowColor: '#000000',
        shadowOpacity: 0.04,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 14,
    },
    imageWrapper: {
        width: 84,
        height: 84,
        borderRadius: 12,
        backgroundColor: '#F3F4F6',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    productImage: {
        width: 84,
        height: 84,
    },
    headerMeta: {
        flex: 1,
    },
    productName: {
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
        lineHeight: 24,
    },
    productBrand: {
        fontSize: 14,
        color: '#6B7280',
        marginTop: 3,
    },
    metaPillsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
        marginTop: 8,
    },
    metaChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#F3F4F6',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    metaChipText: {
        fontSize: 12,
        color: '#4B5563',
        fontWeight: '500',
    },
    favoriteButton: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#F3F4F6',
        justifyContent: 'center',
        alignItems: 'center',
    },
    favoriteButtonActive: {
        backgroundColor: '#FEE2E2',
    },
    savedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 12,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F3F4F6',
    },
    savedText: {
        fontSize: 13,
        color: '#059669',
        fontWeight: '500',
    },
    verdictCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
    },
    verdictTextWrap: {
        flex: 1,
    },
    verdictTitle: {
        fontSize: 16,
        fontWeight: '700',
    },
    verdictSubtitle: {
        fontSize: 13,
        color: '#374151',
        marginTop: 2,
        lineHeight: 19,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 12,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    sectionTitleInline: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111827',
    },
    scoreLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: '#6B7280',
        marginBottom: 8,
    },
    nutriscoreRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    nutriscoreTile: {
        flex: 1,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    nutriscoreTileInactive: {
        opacity: 0.28,
    },
    nutriscoreTileActive: {
        height: 48,
        borderWidth: 2.5,
        borderColor: '#111827',
        transform: [{ scale: 1.04 }],
    },
    nutriscoreLetter: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
    nutriscoreLetterActive: {
        fontSize: 20,
        fontWeight: '800',
    },
    unknownScoreNote: {
        fontSize: 13,
        color: '#6B7280',
        marginTop: 8,
    },
    divider: {
        height: 1,
        backgroundColor: '#F3F4F6',
        marginVertical: 14,
    },
    novaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    novaBadge: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        minWidth: 78,
        alignItems: 'center',
    },
    novaBadgeText: {
        color: '#FFFFFF',
        fontWeight: '800',
        fontSize: 13,
    },
    novaTextWrap: {
        flex: 1,
    },
    novaTitle: {
        fontSize: 13,
        fontWeight: '600',
        color: '#6B7280',
    },
    novaDescription: {
        fontSize: 14,
        fontWeight: '600',
        color: '#111827',
        marginTop: 2,
    },
    alertsList: {
        gap: 8,
    },
    alertRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
    },
    alertRowText: {
        flex: 1,
    },
    alertLabel: {
        fontSize: 14,
        fontWeight: '700',
    },
    alertDetail: {
        fontSize: 13,
        color: '#4B5563',
        marginTop: 2,
    },
    nutrientRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 11,
    },
    nutrientRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    nutrientLabel: {
        fontSize: 14,
        color: '#111827',
        fontWeight: '500',
    },
    nutrientLabelIndented: {
        paddingLeft: 14,
        color: '#4B5563',
        fontWeight: '400',
    },
    nutrientValueWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    levelDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    nutrientValue: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
    },
    ingredientsText: {
        fontSize: 14,
        color: '#374151',
        lineHeight: 21,
    },
    primaryButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#10B981',
        paddingHorizontal: 22,
        paddingVertical: 14,
        borderRadius: 12,
        width: '100%',
    },
    primaryButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
    },
    secondaryButton: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        marginTop: 10,
    },
    secondaryButtonText: {
        color: '#059669',
        fontSize: 15,
        fontWeight: '600',
    },
    bottomScanButton: {
        marginTop: 4,
    },
    buttonPressed: {
        opacity: 0.8,
    },
});
