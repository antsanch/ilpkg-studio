import React, { useEffect, useState } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    List,
    ListItem,
    ListItemText,
    CircularProgress,
    Typography,
    Chip,
    Stack,
    Alert,
} from '@mui/material';
import CloudQueueIcon from '@mui/icons-material/CloudQueue';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import axios from 'axios';
import { useStudioStore } from '../../Stores/useStudioStore';
import { IlpkgPacker } from '../../Services/IlpkgPacker';

interface CloudProjectsDialogProps {
    open: boolean;
    onClose: () => void;
}

interface LessonListItem {
    id: string;
    title: string;
    slug: string;
    draft_package_path?: string | null;
    manifest_draft?: any;
    lesson_draft?: any;
    draft_saved_at?: string | null;
    current_release?: {
        id: string;
        version: string;
        package_path?: string | null;
    } | null;
}

/**
 * Diálogo para listar y abrir proyectos/borradores guardados en el servidor.
 */
export const CloudProjectsDialog: React.FC<CloudProjectsDialogProps> = ({ open, onClose }) => {
    const { loadPackageData, setCloudSaveState } = useStudioStore();
    const [lessons, setLessons] = useState<LessonListItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [openingId, setOpeningId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        setLoading(true);
        setError(null);
        axios.get('/api/lessons')
            .then((res) => setLessons(res.data.data || []))
            .catch((err) => setError(err?.response?.data?.message || 'No se pudieron cargar los proyectos.'))
            .finally(() => setLoading(false));
    }, [open]);

    const handleOpenLesson = async (item: LessonListItem) => {
        setOpeningId(item.id);
        setError(null);
        try {
            const pkgPath = item.draft_package_path || item.current_release?.package_path;
            if (pkgPath) {
                const url = pkgPath === 'demo.ilpkg' || pkgPath.startsWith('/') || pkgPath.startsWith('http')
                    ? (pkgPath === 'demo.ilpkg' ? '/demo.ilpkg' : pkgPath)
                    : `/storage/${pkgPath}`;
                const res = await fetch(url);
                if (res.ok) {
                    const blob = await res.blob();
                    const extracted = await IlpkgPacker.extractPackage(blob);
                    loadPackageData(
                        item.manifest_draft || extracted.manifest,
                        item.lesson_draft || extracted.lesson,
                        extracted.audioBlobUrl,
                        extracted.modelBlobUrl,
                        {
                            lessonId: item.id,
                            audioClips: extracted.audioClips,
                            masterAudioBlob: extracted.audioBlob,
                            modelFileBlob: extracted.modelBlob,
                            slideAssets: extracted.slideAssets,
                        }
                    );
                    setCloudSaveState('saved', item.draft_saved_at || null);
                    onClose();
                    return;
                }
            }

            if (item.manifest_draft && item.lesson_draft) {
                loadPackageData(item.manifest_draft, item.lesson_draft, undefined, undefined, {
                    lessonId: item.id,
                });
                setCloudSaveState('saved', item.draft_saved_at || null);
                onClose();
                return;
            }

            setError('Este proyecto aún no tiene borrador o release empaquetado.');
        } catch (err: any) {
            setError(err?.message || 'Error al abrir el proyecto desde la nube.');
        } finally {
            setOpeningId(null);
        }
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <CloudQueueIcon color="primary" />
                Proyectos en la Nube
            </DialogTitle>
            <DialogContent dividers>
                {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

                {loading ? (
                    <Stack alignItems="center" py={4}>
                        <CircularProgress size={28} />
                    </Stack>
                ) : lessons.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" textAlign="center" py={3}>
                        No hay proyectos guardados en el servidor aún.
                    </Typography>
                ) : (
                    <List dense>
                        {lessons.map((item) => (
                            <ListItem
                                key={item.id}
                                sx={{
                                    borderRadius: 1.5,
                                    mb: 0.8,
                                    border: '1px solid rgba(255,255,255,0.08)',
                                    bgcolor: 'rgba(255,255,255,0.02)',
                                }}
                                secondaryAction={
                                    <Button
                                        size="small"
                                        variant="outlined"
                                        startIcon={openingId === item.id ? <CircularProgress size={14} /> : <FolderOpenIcon />}
                                        disabled={openingId !== null}
                                        onClick={() => handleOpenLesson(item)}
                                    >
                                        Abrir
                                    </Button>
                                }
                            >
                                <ListItemText
                                    primary={
                                        <Stack direction="row" spacing={1} alignItems="center">
                                            <Typography variant="body2" fontWeight={700}>{item.title}</Typography>
                                            {item.current_release && (
                                                <Chip label={`v${item.current_release.version}`} size="small" color="success" variant="outlined" sx={{ height: 18, fontSize: '0.65rem' }} />
                                            )}
                                        </Stack>
                                    }
                                    secondary={
                                        item.draft_saved_at
                                            ? `Borrador guardado: ${new Date(item.draft_saved_at).toLocaleString()}`
                                            : `Slug: ${item.slug}`
                                    }
                                />
                            </ListItem>
                        ))}
                    </List>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} color="inherit">Cerrar</Button>
            </DialogActions>
        </Dialog>
    );
};
