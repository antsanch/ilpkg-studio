import React, { useState } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    TextField,
    Button,
    Stack,
    Alert,
    CircularProgress,
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import axios from 'axios';
import { useStudioStore } from '../../Stores/useStudioStore';
import { IlpkgPacker } from '../../Services/IlpkgPacker';

interface PublishReleaseDialogProps {
    open: boolean;
    lessonId?: string;
    onClose: () => void;
    onPublished?: (newLessonId: string, version: string) => void;
}

/**
 * Diálogo para publicar un release inmutable .ilpkg hacia el servidor Laravel.
 */
export const PublishReleaseDialog: React.FC<PublishReleaseDialogProps> = ({
    open,
    lessonId,
    onClose,
    onPublished,
}) => {
    const {
        manifest,
        lesson,
        masterAudioBlob,
        audioBlobUrl,
        modelFileBlob,
        modelBlobUrl,
        audioClips,
        slideAssets,
    } = useStudioStore();

    const [version, setVersion] = useState(manifest?.formatVersion || '1.0.0');
    const [changeSummary, setChangeSummary] = useState('Publicación desde ILPKG Studio');
    const [publishing, setPublishing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handlePublish = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!manifest || !lesson) return;
        setPublishing(true);
        setError(null);

        try {
            let audioBlob = masterAudioBlob;
            if (!audioBlob && audioBlobUrl) {
                audioBlob = await (await fetch(audioBlobUrl)).blob();
            }
            if (!audioBlob) {
                audioBlob = new Blob([''], { type: 'audio/wav' });
            }

            let modelBlob = modelFileBlob;
            if (!modelBlob && modelBlobUrl) {
                modelBlob = await (await fetch(modelBlobUrl)).blob();
            }

            const { blob, checksumHex } = await IlpkgPacker.buildPackageBlob({
                manifest,
                lesson,
                audioBlob,
                modelBlob,
                audioClips,
                slideAssets,
            });

            let targetLessonId = lessonId;
            if (!targetLessonId) {
                const createRes = await axios.post('/api/lessons', {
                    title: manifest.metadata.title,
                    slug: manifest.metadata.slug,
                    description: manifest.metadata.description || '',
                });
                targetLessonId = createRes.data.id;
            }

            const form = new FormData();
            form.append('version', version.trim());
            form.append('checksum', checksumHex);
            form.append('manifest', JSON.stringify(manifest));
            form.append('lesson', JSON.stringify(lesson));
            form.append('change_summary', changeSummary.trim());
            form.append('package_file', blob, `${manifest.metadata.slug || 'lesson'}.ilpkg`);

            await axios.post(`/lessons/${targetLessonId}/releases`, form);
            onPublished?.(targetLessonId!, version.trim());
            onClose();
        } catch (err: any) {
            setError(err?.response?.data?.message || err?.message || 'Error al publicar release.');
        } finally {
            setPublishing(false);
        }
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
            <form onSubmit={handlePublish}>
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <CloudUploadIcon color="primary" />
                    Publicar Release en Servidor
                </DialogTitle>
                <DialogContent dividers>
                    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
                    <Stack spacing={2} sx={{ mt: 0.5 }}>
                        <TextField
                            label="Versión Semántica"
                            value={version}
                            onChange={(e) => setVersion(e.target.value)}
                            required
                            size="small"
                            fullWidth
                        />
                        <TextField
                            label="Resumen de Cambios"
                            value={changeSummary}
                            onChange={(e) => setChangeSummary(e.target.value)}
                            multiline
                            rows={2}
                            size="small"
                            fullWidth
                        />
                    </Stack>
                </DialogContent>
                <DialogActions sx={{ px: 3, py: 1.5 }}>
                    <Button onClick={onClose} color="inherit" disabled={publishing}>
                        Cancelar
                    </Button>
                    <Button
                        type="submit"
                        variant="contained"
                        color="primary"
                        disabled={publishing || !manifest}
                        startIcon={publishing ? <CircularProgress size={14} color="inherit" /> : <CloudUploadIcon />}
                    >
                        {publishing ? 'Publicando...' : 'Publicar'}
                    </Button>
                </DialogActions>
            </form>
        </Dialog>
    );
};
