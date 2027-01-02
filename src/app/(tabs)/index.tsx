import { Ionicons } from '@expo/vector-icons';
import {
    BarcodeScanningResult,
    BarcodeType,
    CameraView,
    useCameraPermissions,
} from 'expo-camera';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';

const SUPPORTED_BARCODE_TYPES: BarcodeType[] = [
    'ean13',
    'ean8',
    'upc_a',
    'upc_e',
    'code128',
    'code39',
];

export default function ScannerScreen() {
    const [permission, requestPermission] = useCameraPermissions();
    const isFocused = useIsFocused();

    const [torchEnabled, setTorchEnabled] = useState(false);
    const [isScanLocked, setIsScanLocked] = useState(false);
    const [manualModalVisible, setManualModalVisible] = useState(false);
    const [manualBarcode, setManualBarcode] = useState('');
    const [manualError, setManualError] = useState<string | null>(null);

    const scanLockRef = useRef(false);

    useFocusEffect(
        useCallback(() => {
            scanLockRef.current = false;
            setIsScanLocked(false);

            return () => {
                setTorchEnabled(false);
            };
        }, [])
    );

    const openProductPage = useCallback((rawBarcode: string) => {
        const cleanBarcode = rawBarcode.trim();
        if (!cleanBarcode) {
            return;
        }

        scanLockRef.current = true;
        setIsScanLocked(true);
        setTorchEnabled(false);

        router.push({
            pathname: '/product/[barcode]',
            params: { barcode: cleanBarcode },
        });
    }, []);

    const handleBarcodeScanned = useCallback(
        (result: BarcodeScanningResult) => {
            if (scanLockRef.current || !result.data) {
                return;
            }
            openProductPage(result.data);
        },
        [openProductPage]
    );

    const handleManualSubmit = useCallback(() => {
        const cleaned = manualBarcode.replace(/\s+/g, '');
        if (!/^\d{6,14}$/.test(cleaned)) {
            setManualError('Veuillez saisir un code-barres valide (6 à 14 chiffres).');
            return;
        }

        setManualError(null);
        setManualModalVisible(false);
        setManualBarcode('');
        openProductPage(cleaned);
    }, [manualBarcode, openProductPage]);

    const openManualEntry = useCallback(() => {
        setManualError(null);
        setManualModalVisible(true);
    }, []);

    if (!permission) {
        return (
            <View style={styles.centeredContainer}>
                <ActivityIndicator size="large" color="#10B981" />
                <Text style={styles.loadingText}>Initialisation de la caméra…</Text>
            </View>
        );
    }

    if (!permission.granted) {
        return (
            <View style={styles.centeredContainer}>
                <View style={styles.permissionIconWrap}>
                    <Ionicons name="camera-outline" size={44} color="#10B981" />
                </View>
                <Text style={styles.permissionTitle}>Accès à la caméra requis</Text>
                <Text style={styles.permissionSubtitle}>
                    Autorisez NutriPlate à utiliser la caméra pour scanner les codes-barres de vos
                    produits alimentaires.
                </Text>

                <Pressable
                    style={({ pressed }) => [
                        styles.primaryButton,
                        pressed && styles.buttonPressed,
                    ]}
                    onPress={requestPermission}
                >
                    <Ionicons name="camera" size={20} color="#FFFFFF" />
                    <Text style={styles.primaryButtonText}>Autoriser la caméra</Text>
                </Pressable>

                <Pressable
                    style={({ pressed }) => [
                        styles.secondaryButton,
                        pressed && styles.buttonPressed,
                    ]}
                    onPress={openManualEntry}
                >
                    <Ionicons name="keypad-outline" size={18} color="#10B981" />
                    <Text style={styles.secondaryButtonText}>Saisir un code-barres manuellement</Text>
                </Pressable>

                <ManualBarcodeModal
                    visible={manualModalVisible}
                    value={manualBarcode}
                    error={manualError}
                    onChangeText={(text) => {
                        setManualBarcode(text);
                        if (manualError) setManualError(null);
                    }}
                    onClose={() => setManualModalVisible(false)}
                    onSubmit={handleManualSubmit}
                />
            </View>
        );
    }

    return (
        <View style={styles.scannerContainer}>
            {isFocused && (
                <CameraView
                    style={StyleSheet.absoluteFill}
                    facing="back"
                    enableTorch={torchEnabled}
                    barcodeScannerSettings={{
                        barcodeTypes: SUPPORTED_BARCODE_TYPES,
                    }}
                    onBarcodeScanned={
                        isScanLocked || manualModalVisible ? undefined : handleBarcodeScanned
                    }
                />
            )}

            <View style={styles.overlay} pointerEvents="box-none">
                <View style={styles.topSection}>
                    <View style={styles.instructionPill}>
                        <Ionicons name="barcode-outline" size={18} color="#10B981" />
                        <Text style={styles.instructionText}>
                            Placez le code-barres dans le cadre
                        </Text>
                    </View>
                </View>

                <View style={styles.middleRow}>
                    <View style={styles.sideMask} />
                    <View style={styles.scanFrame}>
                        <View style={[styles.corner, styles.topLeft]} />
                        <View style={[styles.corner, styles.topRight]} />
                        <View style={[styles.corner, styles.bottomLeft]} />
                        <View style={[styles.corner, styles.bottomRight]} />
                        <View style={styles.scanLine} />
                    </View>
                    <View style={styles.sideMask} />
                </View>

                <View style={styles.bottomSection}>
                    {isScanLocked ? (
                        <View style={styles.detectedBadge}>
                            <ActivityIndicator size="small" color="#FFFFFF" />
                            <Text style={styles.detectedText}>Ouverture de la fiche produit…</Text>
                        </View>
                    ) : (
                        <Text style={styles.helperText}>
                            EAN-13, EAN-8 et UPC détectés automatiquement
                        </Text>
                    )}

                    <View style={styles.controlsRow}>
                        <Pressable
                            style={({ pressed }) => [
                                styles.controlButton,
                                torchEnabled && styles.controlButtonActive,
                                pressed && styles.buttonPressed,
                            ]}
                            onPress={() => setTorchEnabled((prev) => !prev)}
                            accessibilityLabel="Activer ou désactiver le flash"
                        >
                            <Ionicons
                                name={torchEnabled ? 'flash' : 'flash-outline'}
                                size={22}
                                color={torchEnabled ? '#111827' : '#FFFFFF'}
                            />
                            <Text
                                style={[
                                    styles.controlButtonText,
                                    torchEnabled && styles.controlButtonTextActive,
                                ]}
                            >
                                {torchEnabled ? 'Flash activé' : 'Flash'}
                            </Text>
                        </Pressable>

                        <Pressable
                            style={({ pressed }) => [
                                styles.controlButton,
                                pressed && styles.buttonPressed,
                            ]}
                            onPress={openManualEntry}
                            accessibilityLabel="Saisir un code-barres manuellement"
                        >
                            <Ionicons name="keypad-outline" size={22} color="#FFFFFF" />
                            <Text style={styles.controlButtonText}>Saisie manuelle</Text>
                        </Pressable>
                    </View>
                </View>
            </View>

            <ManualBarcodeModal
                visible={manualModalVisible}
                value={manualBarcode}
                error={manualError}
                onChangeText={(text) => {
                    setManualBarcode(text);
                    if (manualError) setManualError(null);
                }}
                onClose={() => setManualModalVisible(false)}
                onSubmit={handleManualSubmit}
            />
        </View>
    );
}

interface ManualBarcodeModalProps {
    visible: boolean;
    value: string;
    error: string | null;
    onChangeText: (text: string) => void;
    onClose: () => void;
    onSubmit: () => void;
}

function ManualBarcodeModal({
    visible,
    value,
    error,
    onChangeText,
    onClose,
    onSubmit,
}: ManualBarcodeModalProps) {
    return (
        <Modal
            visible={visible}
            animationType="slide"
            transparent
            onRequestClose={onClose}
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.modalBackdrop}
            >
                <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
                <View style={styles.modalSheet}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>Saisie manuelle</Text>
                        <Pressable
                            onPress={onClose}
                            hitSlop={10}
                            accessibilityLabel="Fermer"
                        >
                            <Ionicons name="close" size={24} color="#6B7280" />
                        </Pressable>
                    </View>

                    <Text style={styles.modalSubtitle}>
                        Entrez le numéro inscrit sous le code-barres du produit.
                    </Text>

                    <TextInput
                        style={[styles.input, error ? styles.inputError : null]}
                        value={value}
                        onChangeText={onChangeText}
                        placeholder="Ex. 3017620422003"
                        placeholderTextColor="#9CA3AF"
                        keyboardType="number-pad"
                        returnKeyType="search"
                        maxLength={14}
                        autoFocus
                        onSubmitEditing={onSubmit}
                    />

                    {error && <Text style={styles.errorText}>{error}</Text>}

                    <View style={styles.modalActions}>
                        <Pressable
                            style={({ pressed }) => [
                                styles.modalCancelButton,
                                pressed && styles.buttonPressed,
                            ]}
                            onPress={onClose}
                        >
                            <Text style={styles.modalCancelText}>Annuler</Text>
                        </Pressable>

                        <Pressable
                            style={({ pressed }) => [
                                styles.modalSubmitButton,
                                pressed && styles.buttonPressed,
                            ]}
                            onPress={onSubmit}
                        >
                            <Ionicons name="search" size={18} color="#FFFFFF" />
                            <Text style={styles.modalSubmitText}>Rechercher</Text>
                        </Pressable>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const FRAME_WIDTH = 270;
const FRAME_HEIGHT = 170;
const CORNER_SIZE = 28;
const CORNER_THICKNESS = 4;

const styles = StyleSheet.create({
    scannerContainer: {
        flex: 1,
        backgroundColor: '#000000',
    },
    centeredContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#F9FAFB',
        padding: 28,
    },
    loadingText: {
        marginTop: 12,
        fontSize: 15,
        color: '#6B7280',
    },
    permissionIconWrap: {
        width: 84,
        height: 84,
        borderRadius: 42,
        backgroundColor: '#ECFDF5',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    permissionTitle: {
        fontSize: 21,
        fontWeight: '700',
        color: '#111827',
        textAlign: 'center',
    },
    permissionSubtitle: {
        fontSize: 15,
        color: '#6B7280',
        textAlign: 'center',
        marginTop: 10,
        marginBottom: 28,
        lineHeight: 22,
    },
    primaryButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#10B981',
        paddingHorizontal: 24,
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
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D1FAE5',
        paddingHorizontal: 20,
        paddingVertical: 13,
        borderRadius: 12,
        width: '100%',
        marginTop: 12,
    },
    secondaryButtonText: {
        color: '#059669',
        fontSize: 15,
        fontWeight: '600',
    },
    buttonPressed: {
        opacity: 0.8,
    },
    overlay: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        justifyContent: 'space-between',
    },
    topSection: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.58)',
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingBottom: 24,
        paddingHorizontal: 20,
    },
    instructionPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(17, 24, 39, 0.82)',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.14)',
    },
    instructionText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
    },
    middleRow: {
        flexDirection: 'row',
        height: FRAME_HEIGHT,
    },
    sideMask: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.58)',
    },
    scanFrame: {
        width: FRAME_WIDTH,
        height: FRAME_HEIGHT,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scanLine: {
        width: '86%',
        height: 2,
        backgroundColor: 'rgba(16, 185, 129, 0.85)',
        borderRadius: 2,
    },
    corner: {
        position: 'absolute',
        width: CORNER_SIZE,
        height: CORNER_SIZE,
        borderColor: '#10B981',
    },
    topLeft: {
        top: 0,
        left: 0,
        borderTopWidth: CORNER_THICKNESS,
        borderLeftWidth: CORNER_THICKNESS,
        borderTopLeftRadius: 12,
    },
    topRight: {
        top: 0,
        right: 0,
        borderTopWidth: CORNER_THICKNESS,
        borderRightWidth: CORNER_THICKNESS,
        borderTopRightRadius: 12,
    },
    bottomLeft: {
        bottom: 0,
        left: 0,
        borderBottomWidth: CORNER_THICKNESS,
        borderLeftWidth: CORNER_THICKNESS,
        borderBottomLeftRadius: 12,
    },
    bottomRight: {
        bottom: 0,
        right: 0,
        borderBottomWidth: CORNER_THICKNESS,
        borderRightWidth: CORNER_THICKNESS,
        borderBottomRightRadius: 12,
    },
    bottomSection: {
        flex: 1.2,
        backgroundColor: 'rgba(0, 0, 0, 0.58)',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 20,
        paddingBottom: 32,
        paddingHorizontal: 20,
    },
    helperText: {
        color: 'rgba(255, 255, 255, 0.78)',
        fontSize: 13,
        textAlign: 'center',
    },
    detectedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#10B981',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 999,
    },
    detectedText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
    },
    controlsRow: {
        flexDirection: 'row',
        gap: 12,
        width: '100%',
        maxWidth: 360,
    },
    controlButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: 'rgba(17, 24, 39, 0.82)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.2)',
        paddingVertical: 14,
        paddingHorizontal: 14,
        borderRadius: 14,
    },
    controlButtonActive: {
        backgroundColor: '#FDE047',
        borderColor: '#FACC15',
    },
    controlButtonText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
    },
    controlButtonTextActive: {
        color: '#111827',
    },
    modalBackdrop: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
    },
    modalSheet: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 24,
        paddingTop: 22,
        paddingBottom: 32,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#111827',
    },
    modalSubtitle: {
        fontSize: 14,
        color: '#6B7280',
        marginTop: 6,
        marginBottom: 16,
    },
    input: {
        borderWidth: 1.5,
        borderColor: '#D1D5DB',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 18,
        fontWeight: '600',
        color: '#111827',
        backgroundColor: '#F9FAFB',
        letterSpacing: 1,
    },
    inputError: {
        borderColor: '#EF4444',
    },
    errorText: {
        color: '#DC2626',
        fontSize: 13,
        marginTop: 8,
    },
    modalActions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 20,
    },
    modalCancelButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: '#F3F4F6',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalCancelText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#374151',
    },
    modalSubmitButton: {
        flex: 1.4,
        flexDirection: 'row',
        gap: 8,
        paddingVertical: 14,
        borderRadius: 12,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalSubmitText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#FFFFFF',
    },
});
