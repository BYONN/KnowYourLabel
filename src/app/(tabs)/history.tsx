import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { getDatabase } from '../../services/database';

interface ScanHistoryItem {
  id: number;
  barcode: string;
  name: string;
  brand: string | null;
  image_url: string | null;
  nutriscore: string | null;
  nova_group: number | null;
  sugars_100g: number | null;
  salt_100g: number | null;
  saturated_fat_100g: number | null;
  is_favorite: number;
  scanned_at: string;
}

type FilterType = 'all' | 'recommended' | 'favorites';

const PRIMARY_COLOR = '#10B981';

const FILTERS: { key: FilterType; label: string }[] = [
  { key: 'all', label: 'Tous' },
  { key: 'recommended', label: 'Recommandés' },
  { key: 'favorites', label: 'Favoris' },
];

function getNutriScoreStyle(nutriscore: string | null): {
  label: string;
  color: string;
} {
  const normalized = (nutriscore ?? 'unknown').trim().toLowerCase();

  switch (normalized) {
    case 'a':
      return { label: 'A', color: '#10B981' };
    case 'b':
      return { label: 'B', color: '#10B981' };
    case 'c':
      return { label: 'C', color: '#F59E0B' };
    case 'd':
      return { label: 'D', color: '#EF4444' };
    case 'e':
      return { label: 'E', color: '#EF4444' };
    default:
      return { label: '?', color: '#6B7280' };
  }
}

function formatScanDate(rawDate: string): string {
  if (!rawDate) return '';
  const isoCandidate = rawDate.includes('T')
    ? rawDate
    : `${rawDate.replace(' ', 'T')}Z`;
  const parsed = new Date(isoCandidate);

  if (Number.isNaN(parsed.getTime())) {
    return rawDate;
  }

  return parsed.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function HistoryScreen() {
  const [items, setItems] = useState<ScanHistoryItem[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const fetchHistory = useCallback(async (isRefresh = false): Promise<ScanHistoryItem[] | null> => {
    if (isRefresh) {
      setRefreshing(true);
    }
    try {
      const db = await getDatabase();
      const rows = await db.getAllAsync<ScanHistoryItem>(
        'SELECT * FROM scan_history ORDER BY scanned_at DESC'
      );
      return rows;
    } catch (error) {
      console.error("Erreur lors du chargement de l'historique :", error);
      Alert.alert(
        'Erreur',
        "Impossible de charger l'historique des produits scannés."
      );
      return null;
    } finally {
      if (isRefresh) {
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let isActive = true;

      fetchHistory(false).then((rows) => {
        if (!isActive) return;
        if (rows !== null) {
          setItems(rows);
        }
        setLoading(false);
      });

      return () => {
        isActive = false;
      };
    }, [fetchHistory])
  );

  const handleRefresh = useCallback(async () => {
    const rows = await fetchHistory(true);
    if (rows !== null) {
      setItems(rows);
    }
  }, [fetchHistory]);

  const filteredItems = useMemo(() => {
    switch (activeFilter) {
      case 'recommended':
        return items.filter((item) => {
          const score = (item.nutriscore ?? '').trim().toLowerCase();
          return score === 'a' || score === 'b';
        });
      case 'favorites':
        return items.filter((item) => item.is_favorite === 1);
      default:
        return items;
    }
  }, [items, activeFilter]);

  const handleToggleFavorite = useCallback(async (item: ScanHistoryItem) => {
    const nextValue = item.is_favorite === 1 ? 0 : 1;
    try {
      const db = await getDatabase();
      await db.runAsync(
        'UPDATE scan_history SET is_favorite = ? WHERE id = ?',
        [nextValue, item.id]
      );
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, is_favorite: nextValue } : row
        )
      );
    } catch (error) {
      console.error('Erreur lors de la mise à jour du favori :', error);
      Alert.alert('Erreur', 'Impossible de mettre à jour le statut favori.');
    }
  }, []);

  const handleDeleteItem = useCallback((item: ScanHistoryItem) => {
    Alert.alert(
      'Supprimer le produit',
      `Voulez-vous supprimer « ${item.name} » de votre historique ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              const db = await getDatabase();
              await db.runAsync('DELETE FROM scan_history WHERE id = ?', [
                item.id,
              ]);
              setItems((prev) => prev.filter((row) => row.id !== item.id));
            } catch (error) {
              console.error('Erreur lors de la suppression :', error);
              Alert.alert(
                'Erreur',
                "Impossible de supprimer ce produit de l'historique."
              );
            }
          },
        },
      ]
    );
  }, []);

  const handleImageError = useCallback((id: number) => {
    setFailedImages((prev) => ({ ...prev, [id]: true }));
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: ScanHistoryItem }) => {
      const badge = getNutriScoreStyle(item.nutriscore);
      const isFavorite = item.is_favorite === 1;
      const showImage = Boolean(item.image_url) && !failedImages[item.id];

      return (
        <View style={styles.card}>
          {showImage ? (
            <Image
              source={{ uri: item.image_url as string }}
              style={styles.thumbnail}
              resizeMode="cover"
              onError={() => handleImageError(item.id)}
            />
          ) : (
            <View style={styles.thumbnailPlaceholder}>
              <Ionicons
                name="fast-food-outline"
                size={26}
                color={'#9CA3AF' as string}
              />
            </View>
          )}

          <View style={styles.infoContainer}>
            <Text style={styles.productName} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.productBrand} numberOfLines={1}>
              {item.brand?.trim() || 'Marque inconnue'}
            </Text>
            <View style={styles.metaRow}>
              <View
                style={[styles.nutriBadge, { backgroundColor: badge.color }]}
              >
                <Text style={styles.nutriBadgeLabel}>Nutri-Score</Text>
                <Text style={styles.nutriBadgeValue}>{badge.label}</Text>
              </View>
              <Text style={styles.scanDate} numberOfLines={1}>
                {formatScanDate(item.scanned_at)}
              </Text>
            </View>
          </View>

          <View style={styles.actionsContainer}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => handleToggleFavorite(item)}
              accessibilityLabel={
                isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'
              }
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name={isFavorite ? 'heart' : 'heart-outline'}
                size={22}
                color={(isFavorite ? '#EF4444' : '#6B7280') as string}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => handleDeleteItem(item)}
              accessibilityLabel="Supprimer de l'historique"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name="trash-outline"
                size={20}
                color={'#6B7280' as string}
              />
            </TouchableOpacity>
          </View>
        </View>
      );
    },
    [failedImages, handleDeleteItem, handleImageError, handleToggleFavorite]
  );

  const renderEmptyState = useCallback(() => {
    let icon: keyof typeof Ionicons.glyphMap = 'barcode-outline';
    let title = 'Aucun produit scanné';
    let subtitle =
      "Scannez un produit depuis l'onglet Scanner pour le retrouver ici.";

    if (activeFilter === 'recommended') {
      icon = 'leaf-outline';
      title = 'Aucun produit recommandé';
      subtitle = 'Aucun produit avec un Nutri-Score A ou B pour le moment.';
    } else if (activeFilter === 'favorites') {
      icon = 'heart-outline';
      title = 'Aucun favori';
      subtitle =
        "Appuyez sur le cœur d'un produit pour l'ajouter à vos favoris.";
    }

    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconCircle}>
          <Ionicons name={icon} size={36} color={'#9CA3AF' as string} />
        </View>
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptySubtitle}>{subtitle}</Text>
      </View>
    );
  }, [activeFilter]);

  return (
    <View style={styles.container}>
      <View style={styles.filterBar}>
        {FILTERS.map((filter) => {
          const isActive = activeFilter === filter.key;
          return (
            <TouchableOpacity
              key={filter.key}
              style={[
                styles.filterButton,
                isActive && styles.filterButtonActive,
              ]}
              onPress={() => setActiveFilter(filter.key)}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.filterButtonText,
                  isActive && styles.filterButtonTextActive,
                ]}
              >
                {filter.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={PRIMARY_COLOR} />
          <Text style={styles.loadingText}>Chargement de l&apos;historique...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          ListEmptyComponent={renderEmptyState}
          contentContainerStyle={[
            styles.listContent,
            filteredItems.length === 0 && styles.listContentEmpty,
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={PRIMARY_COLOR}
              colors={[PRIMARY_COLOR]}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  filterBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    backgroundColor: '#F9FAFB',
  },
  filterButton: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterButtonActive: {
    backgroundColor: PRIMARY_COLOR,
    borderColor: PRIMARY_COLOR,
  },
  filterButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4B5563',
  },
  filterButtonTextActive: {
    color: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: '#6B7280',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
  },
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  thumbnail: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    marginRight: 12,
  },
  thumbnailPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  infoContainer: {
    flex: 1,
    marginRight: 8,
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  productBrand: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
    flexWrap: 'wrap',
  },
  nutriBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    gap: 4,
  },
  nutriBadgeLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FFFFFF',
    opacity: 0.9,
  },
  nutriBadgeValue: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  scanDate: {
    fontSize: 11,
    color: '#9CA3AF',
    flexShrink: 1,
  },
  actionsContainer: {
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  actionButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F9FAFB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
  },
});
