import React, { useState, useEffect } from 'react';
import {
    Drawer,
    Box,
    Typography,
    Stack,
    IconButton,
    Tabs,
    Tab,
    Alert,
    Button,
    Chip,
    Divider,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import CollectionsIcon from '@mui/icons-material/Collections';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline';
import axios from 'axios';
import { SlideAssetEntry, useStudioStore } from '../../../Stores/useStudioStore';
import { FileDropZone } from '../../Common/FileDropZone';
import { MediaThumbnailCard } from '../../Common/MediaThumbnailCard';
import { PdfSlideExtractor } from '../../../Services/PdfSlideExtractor';
import { PptxAssetExtractor } from '../../../Services/PptxAssetExtractor';
import { GltfInspector } from '../../../Services/GltfInspector';

interface MediaLibraryDrawerProps {
    open: boolean;
    onClose: () => void;
}

interface ServerCapabilities {
    libreoffice: boolean;
    pdftoppm: boolean;
    imagick: boolean;
}

/**
 * Biblioteca de Medios reutilizable: ingesta de presentaciones, imágenes, SVG, videos loop y modelos 3D GLB.
 */
export const MediaLibraryDrawer: React.FC<MediaLibraryDrawerProps> = ({ open, onClose }) => {
    const {
        slideAssets,
        addSlideAssets,
        removeSlideAsset,
        insertSlideEvent,
        setModelAsset,
        modelAnimations,
        loadedStructures,
        insertAnimationEvent,
    } = useStudioStore();

    const [tab, setTab] = useState(0);
    const [loading, setLoading] = useState(false);
    const [notice, setNotice] = useState<{ severity: 'info' | 'warning' | 'success' | 'error'; text: string } | null>(null);
    const [caps, setCaps] = useState<ServerCapabilities>({ libreoffice: false, pdftoppm: false, imagick: false });

    useEffect(() => {
        if (!open) return;
        axios.get<ServerCapabilities>('/api/media/capabilities')
            .then((res) => setCaps(res.data))
            .catch(() => {});
    }, [open]);

    const handleSlidesImport = async (files: File[]) => {
        setLoading(true);
        setNotice(null);
        try {
            const added: SlideAssetEntry[] = [];
            for (const file of files) {
                const ext = file.name.split('.').pop()?.toLowerCase() || '';

                if (ext === 'pdf') {
                    const extracted = await PdfSlideExtractor.extractSlides(file);
                    added.push(...extracted);
                } else if (['pptx', 'ppt', 'odp'].includes(ext)) {
                    if (caps.libreoffice) {
                        const form = new FormData();
                        form.append('presentation', file);
                        const res = await axios.post('/api/media/convert-presentation', form);
                        for (const s of res.data.slides || []) {
                            const blobRes = await fetch(s.url);
                            const blob = await blobRes.blob();
                            const id = `${s.id}_${Date.now().toString(36)}`;
                            added.push({
                                id,
                                title: `${file.name} #${s.slideNumber}`,
                                path: `slides/${id}.webp`,
                                mimeType: 'image/webp',
                                mediaType: 'image',
                                blob,
                                url: URL.createObjectURL(blob),
                                width: s.width,
                                height: s.height,
                            });
                        }
                    } else if (ext === 'pptx') {
                        const extracted = await PptxAssetExtractor.extractEmbeddedMedia(file);
                        added.push(...extracted);
                        setNotice({
                            severity: 'warning',
                            text: 'Servidor sin LibreOffice: se extrajeron las imágenes embebidas del PPTX. Para fidelidad 100%, expórtalo a PDF y súbelo.',
                        });
                    } else {
                        throw new Error('Este servidor no tiene LibreOffice. Exporta la presentación a PDF para convertirla al instante.');
                    }
                } else {
                    const isSvg = ext === 'svg';
                    const id = `slide_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
                    added.push({
                        id,
                        title: file.name,
                        path: `slides/${id}.${ext || 'png'}`,
                        mimeType: file.type || (isSvg ? 'image/svg+xml' : 'image/png'),
                        mediaType: isSvg ? 'animated_svg' : 'image',
                        blob: file,
                        url: URL.createObjectURL(file),
                    });
                }
            }
            if (added.length > 0) {
                addSlideAssets(added);
                setNotice((prev) => prev || { severity: 'success', text: `${added.length} recurso(s) agregados a la biblioteca.` });
            }
        } catch (err: any) {
            setNotice({ severity: 'error', text: err?.response?.data?.message || err?.message || 'Error procesando recurso.' });
        } finally {
            setLoading(false);
        }
    };

    const handleVideoImport = (files: File[]) => {
        const added: SlideAssetEntry[] = files.map((file) => {
            const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4';
            const id = `vid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
            return {
                id,
                title: file.name,
                path: `slides/${id}.${ext}`,
                mimeType: file.type || `video/${ext}`,
                mediaType: 'video_loop',
                blob: file,
                url: URL.createObjectURL(file),
            };
        });
        addSlideAssets(added);
        setNotice({ severity: 'success', text: `${added.length} video(s) loop agregados.` });
    };

    const handleModelImport = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        setLoading(true);
        setNotice(null);
        try {
            const info = await GltfInspector.inspectBlob(file);
            const url = URL.createObjectURL(file);
            setModelAsset(file, url, info.structures, info.animations);
            setNotice({
                severity: 'success',
                text: `Modelo cargado: ${info.structures.length} mallas y ${info.animations.length} animaciones detectadas.`,
            });
        } catch (err: any) {
            setNotice({ severity: 'error', text: err?.message || 'No se pudo leer el modelo GLB/GLTF.' });
        } finally {
            setLoading(false);
        }
    };

    const slidesList = Object.values(slideAssets).filter((s) => s.mediaType !== 'video_loop');
    const videosList = Object.values(slideAssets).filter((s) => s.mediaType === 'video_loop');

    return (
        <Drawer anchor="right" open={open} onClose={onClose} PaperProps={{ sx: { width: 420, p: 2, bgcolor: '#0e1117' } }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                <Stack direction="row" alignItems="center" spacing={1}>
                    <CollectionsIcon color="primary" />
                    <Typography variant="subtitle1" fontWeight={700}>Biblioteca de Medios & 3D</Typography>
                </Stack>
                <IconButton size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
            </Stack>

            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ mb: 1.5, minHeight: 36 }}>
                <Tab label={`Láminas (${slidesList.length})`} sx={{ fontSize: '0.75rem', minHeight: 36 }} />
                <Tab label={`Videos (${videosList.length})`} sx={{ fontSize: '0.75rem', minHeight: 36 }} />
                <Tab label="Modelo 3D" sx={{ fontSize: '0.75rem', minHeight: 36 }} />
            </Tabs>

            {notice && (
                <Alert severity={notice.severity} onClose={() => setNotice(null)} sx={{ mb: 1.5, fontSize: '0.75rem' }}>
                    {notice.text}
                </Alert>
            )}

            <Box sx={{ flex: 1, overflowY: 'auto' }}>
                {tab === 0 && (
                    <Stack spacing={2}>
                        <FileDropZone
                            accept=".pdf,.pptx,.ppt,.odp,.webp,.png,.jpg,.jpeg,.svg"
                            multiple
                            loading={loading}
                            label="Importar PDF, PPTX, Imágenes o SVG"
                            hint={caps.libreoffice ? 'LibreOffice + PDF.js activos' : 'PDF en navegador (instantáneo) • PPTX extrae imágenes'}
                            onFilesSelected={handleSlidesImport}
                        />
                        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1 }}>
                            {slidesList.map((item) => (
                                <MediaThumbnailCard
                                    key={item.id}
                                    {...item}
                                    onInsertToTimeline={(id) => insertSlideEvent(id, 10.0)}
                                    onDelete={removeSlideAsset}
                                />
                            ))}
                        </Box>
                    </Stack>
                )}

                {tab === 1 && (
                    <Stack spacing={2}>
                        <FileDropZone
                            accept="video/mp4,video/webm,.mp4,.webm"
                            multiple
                            loading={loading}
                            label="Importar Loops Diagnósticos (.mp4, .webm)"
                            hint="Se reproducen en bucle mudo sincronizados al timeline"
                            onFilesSelected={handleVideoImport}
                        />
                        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1 }}>
                            {videosList.map((item) => (
                                <MediaThumbnailCard
                                    key={item.id}
                                    {...item}
                                    onInsertToTimeline={(id) => insertSlideEvent(id, 15.0)}
                                    onDelete={removeSlideAsset}
                                />
                            ))}
                        </Box>
                    </Stack>
                )}

                {tab === 2 && (
                    <Stack spacing={2}>
                        <FileDropZone
                            accept=".glb,.gltf"
                            loading={loading}
                            label="Importar Modelo 3D (.glb / .gltf)"
                            hint="Extrae automáticamente mallas anatómicas y animaciones"
                            onFilesSelected={handleModelImport}
                        />
                        <Divider />
                        <Box>
                            <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" mb={1}>
                                Mallas Detectadas ({loadedStructures.length})
                            </Typography>
                            <Stack direction="row" flexWrap="wrap" gap={0.5}>
                                {loadedStructures.map((name) => (
                                    <Chip key={name} label={name} size="small" variant="outlined" sx={{ fontSize: '0.68rem' }} />
                                ))}
                            </Stack>
                        </Box>
                        <Box>
                            <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" mb={1}>
                                Animaciones Embebidas ({modelAnimations.length})
                            </Typography>
                            {modelAnimations.length === 0 ? (
                                <Typography variant="caption" color="text.secondary">
                                    El modelo actual no contiene clips de animación GLTF.
                                </Typography>
                            ) : (
                                <Stack spacing={1}>
                                    {modelAnimations.map((clipName) => (
                                        <Button
                                            key={clipName}
                                            size="small"
                                            variant="outlined"
                                            startIcon={<PlayCircleOutlineIcon />}
                                            onClick={() => insertAnimationEvent(clipName, 5.0, false)}
                                            sx={{ justifyContent: 'flex-start', textTransform: 'none' }}
                                        >
                                            Insertar "{clipName}" en Timeline
                                        </Button>
                                    ))}
                                </Stack>
                            )}
                        </Box>
                    </Stack>
                )}
            </Box>
        </Drawer>
    );
};
