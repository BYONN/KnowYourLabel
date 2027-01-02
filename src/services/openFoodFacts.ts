import type { ScanHistoryItem, UserPreferences } from './database';

export type NutriScoreGrade = 'a' | 'b' | 'c' | 'd' | 'e' | 'unknown';
export type NovaGroup = 1 | 2 | 3 | 4 | null;

export interface ProductNutriments {
    energyKcal100g: number | null;
    fat100g: number | null;
    saturatedFat100g: number | null;
    carbohydrates100g: number | null;
    sugars100g: number | null;
    fiber100g: number | null;
    proteins100g: number | null;
    salt100g: number | null;
}

export interface ProductDetails {
    barcode: string;
    name: string;
    brand: string | null;
    quantity: string | null;
    imageUrl: string | null;
    thumbnailUrl: string | null;
    nutriscore: NutriScoreGrade;
    novaGroup: NovaGroup;
    nutriments: ProductNutriments;
    allergensTags: string[];
    ingredientsText: string | null;
}

export interface ProductVerdict {
    level: 'recommended' | 'moderate' | 'not_recommended' | 'unknown';
    title: string;
    subtitle: string;
    color: string;
    backgroundColor: string;
    borderColor: string;
}

export interface NutritionAlert {
    id: string;
    label: string;
    detail: string;
    severity: 'danger' | 'warning' | 'positive';
}

export class OpenFoodFactsError extends Error {
    code: 'NETWORK' | 'TIMEOUT' | 'HTTP';

    constructor(message: string, code: 'NETWORK' | 'TIMEOUT' | 'HTTP') {
        super(message);
        this.name = 'OpenFoodFactsError';
        this.code = code;
    }
}

const API_BASE_URL = 'https://world.openfoodfacts.org/api/v2/product';
const REQUEST_FIELDS = [
    'code',
    'product_name',
    'product_name_fr',
    'brands',
    'quantity',
    'image_front_url',
    'image_front_small_url',
    'nutriscore_grade',
    'nova_group',
    'nutriments',
    'allergens_tags',
    'ingredients_text',
    'ingredients_text_fr',
].join(',');

interface RawOpenFoodFactsResponse {
    status?: number;
    code?: string;
    product?: {
        code?: string;
        product_name?: string;
        product_name_fr?: string;
        brands?: string;
        quantity?: string;
        image_front_url?: string;
        image_front_small_url?: string;
        nutriscore_grade?: string;
        nova_group?: number | string;
        nutriments?: Record<string, unknown>;
        allergens_tags?: string[];
        ingredients_text?: string;
        ingredients_text_fr?: string;
    };
}

function toNullableNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return Math.round(value * 100) / 100;
    }
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) {
            return Math.round(parsed * 100) / 100;
        }
    }
    return null;
}

export function normalizeNutriscore(grade?: string | null): NutriScoreGrade {
    const normalized = grade?.trim().toLowerCase();
    if (
        normalized === 'a' ||
        normalized === 'b' ||
        normalized === 'c' ||
        normalized === 'd' ||
        normalized === 'e'
    ) {
        return normalized;
    }
    return 'unknown';
}

function normalizeNovaGroup(value?: number | string | null): NovaGroup {
    const num = typeof value === 'string' ? Number(value) : value;
    if (num === 1 || num === 2 || num === 3 || num === 4) {
        return num;
    }
    return null;
}

export async function fetchProductByBarcode(barcode: string): Promise<ProductDetails | null> {
    const cleanBarcode = barcode.trim();
    if (!cleanBarcode) {
        return null;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
        const url = `${API_BASE_URL}/${encodeURIComponent(cleanBarcode)}.json?fields=${REQUEST_FIELDS}`;
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                Accept: 'application/json',
                'User-Agent': 'NutriPlate/1.0 (Expo Mobile App)',
            },
            signal: controller.signal,
        });

        if (response.status === 404) {
            return null;
        }

        if (!response.ok) {
            throw new OpenFoodFactsError(
                `Erreur serveur OpenFoodFacts (${response.status}).`,
                'HTTP'
            );
        }

        const data = (await response.json()) as RawOpenFoodFactsResponse;

        if (data.status !== 1 || !data.product) {
            return null;
        }

        const raw = data.product;
        const nutriments = raw.nutriments ?? {};
        const name =
            raw.product_name_fr?.trim() ||
            raw.product_name?.trim() ||
            `Produit #${cleanBarcode}`;

        return {
            barcode: raw.code?.trim() || data.code?.trim() || cleanBarcode,
            name,
            brand: raw.brands?.trim() || null,
            quantity: raw.quantity?.trim() || null,
            imageUrl: raw.image_front_url?.trim() || raw.image_front_small_url?.trim() || null,
            thumbnailUrl: raw.image_front_small_url?.trim() || raw.image_front_url?.trim() || null,
            nutriscore: normalizeNutriscore(raw.nutriscore_grade),
            novaGroup: normalizeNovaGroup(raw.nova_group),
            nutriments: {
                energyKcal100g: toNullableNumber(nutriments['energy-kcal_100g']),
                fat100g: toNullableNumber(nutriments.fat_100g),
                saturatedFat100g: toNullableNumber(nutriments['saturated-fat_100g']),
                carbohydrates100g: toNullableNumber(nutriments.carbohydrates_100g),
                sugars100g: toNullableNumber(nutriments.sugars_100g),
                fiber100g: toNullableNumber(nutriments.fiber_100g),
                proteins100g: toNullableNumber(nutriments.proteins_100g),
                salt100g: toNullableNumber(nutriments.salt_100g),
            },
            allergensTags: Array.isArray(raw.allergens_tags) ? raw.allergens_tags : [],
            ingredientsText:
                raw.ingredients_text_fr?.trim() || raw.ingredients_text?.trim() || null,
        };
    } catch (error) {
        if (error instanceof OpenFoodFactsError) {
            throw error;
        }
        if (error instanceof Error && error.name === 'AbortError') {
            throw new OpenFoodFactsError(
                'La requête a expiré. Vérifiez votre connexion Internet.',
                'TIMEOUT'
            );
        }
        throw new OpenFoodFactsError(
            'Impossible de contacter OpenFoodFacts. Vérifiez votre connexion Internet.',
            'NETWORK'
        );
    } finally {
        clearTimeout(timeoutId);
    }
}

export function productFromHistoryItem(item: ScanHistoryItem): ProductDetails {
    return {
        barcode: item.barcode,
        name: item.name,
        brand: item.brand,
        quantity: null,
        imageUrl: item.image_url,
        thumbnailUrl: item.image_url,
        nutriscore: normalizeNutriscore(item.nutriscore),
        novaGroup: normalizeNovaGroup(item.nova_group),
        nutriments: {
            energyKcal100g: null,
            fat100g: null,
            saturatedFat100g: item.saturated_fat_100g,
            carbohydrates100g: null,
            sugars100g: item.sugars_100g,
            fiber100g: null,
            proteins100g: null,
            salt100g: item.salt_100g,
        },
        allergensTags: [],
        ingredientsText: null,
    };
}

export function getNutritionVerdict(nutriscore: NutriScoreGrade): ProductVerdict {
    switch (nutriscore) {
        case 'a':
        case 'b':
            return {
                level: 'recommended',
                title: 'Produit Recommandé',
                subtitle: 'Bonne qualité nutritionnelle pour une consommation régulière.',
                color: '#059669',
                backgroundColor: '#ECFDF5',
                borderColor: '#A7F3D0',
            };
        case 'c':
            return {
                level: 'moderate',
                title: 'À consommer avec modération',
                subtitle: 'Qualité nutritionnelle moyenne — à équilibrer dans vos repas.',
                color: '#D97706',
                backgroundColor: '#FFFBEB',
                borderColor: '#FDE68A',
            };
        case 'd':
        case 'e':
            return {
                level: 'not_recommended',
                title: 'Produit Déconseillé',
                subtitle: 'Teneur élevée en sucres, sel ou graisses saturées.',
                color: '#DC2626',
                backgroundColor: '#FEF2F2',
                borderColor: '#FECACA',
            };
        default:
            return {
                level: 'unknown',
                title: 'Données incomplètes',
                subtitle: 'Le Nutri-Score n’est pas disponible pour ce produit.',
                color: '#4B5563',
                backgroundColor: '#F3F4F6',
                borderColor: '#E5E7EB',
            };
    }
}

export function getNovaInfo(novaGroup: NovaGroup): {
    label: string;
    description: string;
    color: string;
} {
    switch (novaGroup) {
        case 1:
            return {
                label: 'NOVA 1',
                description: 'Aliments non transformés ou peu transformés',
                color: '#10B981',
            };
        case 2:
            return {
                label: 'NOVA 2',
                description: 'Ingrédients culinaires transformés',
                color: '#84CC16',
            };
        case 3:
            return {
                label: 'NOVA 3',
                description: 'Aliments transformés',
                color: '#F59E0B',
            };
        case 4:
            return {
                label: 'NOVA 4',
                description: 'Aliments ultra-transformés',
                color: '#EF4444',
            };
        default:
            return {
                label: 'NOVA ?',
                description: 'Degré de transformation non renseigné',
                color: '#6B7280',
            };
    }
}

export function evaluateNutritionAlerts(
    product: ProductDetails,
    prefs: UserPreferences | null
): {
    generalAlerts: NutritionAlert[];
    profileAlerts: NutritionAlert[];
} {
    const generalAlerts: NutritionAlert[] = [];
    const profileAlerts: NutritionAlert[] = [];
    const { sugars100g, salt100g, saturatedFat100g, fat100g, proteins100g, carbohydrates100g } =
        product.nutriments;

    if (sugars100g !== null && sugars100g > 15) {
        generalAlerts.push({
            id: 'high-sugar',
            label: 'Riche en sucres',
            detail: `${sugars100g} g pour 100 g`,
            severity: 'danger',
        });
    }

    if (salt100g !== null && salt100g > 1.5) {
        generalAlerts.push({
            id: 'high-salt',
            label: 'Riche en sel',
            detail: `${salt100g} g pour 100 g`,
            severity: 'danger',
        });
    }

    if (saturatedFat100g !== null && saturatedFat100g > 5) {
        generalAlerts.push({
            id: 'high-sat-fat',
            label: 'Riche en graisses saturées',
            detail: `${saturatedFat100g} g pour 100 g`,
            severity: 'warning',
        });
    }

    if (product.novaGroup === 4) {
        generalAlerts.push({
            id: 'ultra-processed',
            label: 'Produit ultra-transformé',
            detail: 'Groupe NOVA 4',
            severity: 'warning',
        });
    }

    if (prefs) {
        if (prefs.gluten_free === 1) {
            const hasGlutenTag = product.allergensTags.some((tag) => {
                const lower = tag.toLowerCase();
                return (
                    lower.includes('gluten') ||
                    lower.includes('wheat') ||
                    lower.includes('barley') ||
                    lower.includes('rye') ||
                    lower.includes('ble')
                );
            });
            if (hasGlutenTag) {
                profileAlerts.push({
                    id: 'pref-gluten',
                    label: 'Contient du gluten',
                    detail: 'Non compatible avec votre régime sans gluten.',
                    severity: 'danger',
                });
            }
        }

        if (prefs.low_sugar === 1 && sugars100g !== null && sugars100g > 10) {
            profileAlerts.push({
                id: 'pref-low-sugar',
                label: 'Trop sucré pour votre objectif',
                detail: `${sugars100g} g/100 g (objectif faible en sucres : ≤ 10 g).`,
                severity: 'danger',
            });
        }

        if (
            prefs.low_fat === 1 &&
            ((fat100g !== null && fat100g > 17.5) ||
                (saturatedFat100g !== null && saturatedFat100g > 5))
        ) {
            profileAlerts.push({
                id: 'pref-low-fat',
                label: 'Riche en lipides pour votre objectif',
                detail:
                    fat100g !== null
                        ? `${fat100g} g de lipides / 100 g.`
                        : `${saturatedFat100g} g de graisses saturées / 100 g.`,
                severity: 'warning',
            });
        }

        if (prefs.high_protein === 1 && proteins100g !== null) {
            if (proteins100g >= 12) {
                profileAlerts.push({
                    id: 'pref-high-protein-ok',
                    label: 'Bonne source de protéines',
                    detail: `${proteins100g} g/100 g — adapté à votre objectif riche en protéines.`,
                    severity: 'positive',
                });
            } else if (proteins100g < 5) {
                profileAlerts.push({
                    id: 'pref-high-protein-low',
                    label: 'Faible en protéines',
                    detail: `${proteins100g} g/100 g par rapport à votre objectif riche en protéines.`,
                    severity: 'warning',
                });
            }
        }

        if (prefs.high_carbs === 1 && carbohydrates100g !== null && carbohydrates100g >= 40) {
            profileAlerts.push({
                id: 'pref-high-carbs-ok',
                label: 'Riche en glucides',
                detail: `${carbohydrates100g} g/100 g — correspond à votre objectif glucidique.`,
                severity: 'positive',
            });
        }
    }

    return { generalAlerts, profileAlerts };
}
