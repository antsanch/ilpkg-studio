import React, { useState } from 'react';
import {
    Drawer,
    Box,
    Typography,
    Stack,
    IconButton,
    Button,
    Chip,
    Divider,
    CircularProgress,
    Alert,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import MicIcon from '@mui/icons-material/Mic';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import LibraryMusicIcon from '@mui/icons-material/LibraryMusic';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useMultiClipManager } from '../../../Hooks/useMultiClipManager';
import { AudioPreviewPlayer } from '../../Common/AudioPreviewPlayer';
import { FileDropZone } from '../../Common/FileDropZone';
import { AudioRecorderModal } from './AudioRecorderModal';

interface AudioClipsDrawerProps {
    open: boolean;
    onClose: () => void;
}

function formatSecs(sec: number): string {
    const mins = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
}

/**
 * Panel lateral de edición no destructiva de tomas de locución y ensamblado Master Audio.
 */
export const AudioClipsDrawer: React.FC<AudioClipsDrawerProps> = ({ open, onClose }) => {
    const {
        clips,
        totalDuration,
        isStitching,
        addClip,
        replaceClip,
        removeClip,
        moveClip,
        importAudioFileAsClip,
        compileMasterAudio,
    } = useMultiClipManager();

    const [recorderOpen, setRecorderOpen] = useState(false);
    const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
    const [statusMsg, setStatusMsg] = useState<string | null>(null);

    const handleAudioConfirmed = (title: string, blob: Blob, url: string, duration: number) => {
        if (replaceTargetId) {
            replaceClip(replaceTargetId, blob, duration, url);
            setReplaceTargetId(null);
        } else {
            addClip(title, blob, duration, url);
        }
    };

    const handleImportFiles = async (files: File[]) => {
        for (const file of files) {
            try {
                await importAudioFileAsClip(file);
            } catch (err: any) {
                setStatusMsg(err?.message || 'Error al importar archivo de audio.');
            }
        }
    };

    const handleCompile = async () => {
        try {
            const result = await compileMasterAudio();
            setStatusMsg(`Pista maestra ensamblada (${formatSecs(result.duration)}).`);
        } catch (err: any) {
            setStatusMsg(err?.message || 'Error al concatenar clips.');
        }
    };

    return (
        <Drawer anchor="right" open={open} onClose={onClose} PaperProps={{ sx: { width: 380, p: 2, bgcolor: '#0e1117' } }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={1}>
                <Stack direction="row" alignItems="center" spacing={1}>
                    <LibraryMusicIcon color="primary" />
                    <Typography variant="subtitle1" fontWeight={700}>Tomas de Locución</Typography>
                    <Chip label={`${clips.length}`} size="small" color="primary" variant="outlined" />
                </Stack>
                <IconButton size="small" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
            </Stack>

            <Typography variant="caption" color="text.secondary" sx={{ mb: 1.5, display: 'block' }}>
                Graba o importa fragmentos independientes. Puedes regrabar o reordenar sin perder las demás tomas.
            </Typography>

            {statusMsg && (
                <Alert severity="info" onClose={() => setStatusMsg(null)} sx={{ mb: 1.5, py: 0 }}>
                    {statusMsg}
                </Alert>
            )}

            <FileDropZone
                accept="audio/*"
                multiple
                label="Importar audio (.wav, .mp3, .webm)"
                hint="Arrastra o haz clic para agregar como toma"
                onFilesSelected={handleImportFiles}
            />

            <Divider sx={{ my: 1.5 }} />

            <Box sx={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1 }}>
                {clips.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" textAlign="center" sx={{ py: 4 }}>
                        No hay tomas aún. Graba tu primera sección.
                    </Typography>
                ) : (
                    clips.map((clip, idx) => (
                        <Box
                            key={clip.id}
                            sx={{
                                p: 1,
                                borderRadius: 1.5,
                                bgcolor: 'rgba(255,255,255,0.03)',
                                border: '1px solid rgba(255,255,255,0.08)',
                            }}
                        >
                            <Stack direction="row" alignItems="center" justifyContent="space-between" mb={0.5}>
                                <Typography variant="caption" fontWeight={700} noWrap sx={{ maxWidth: 180 }}>
                                    {idx + 1}. {clip.title}
                                </Typography>
                                <Stack direction="row" spacing={0.2}>
                                    <IconButton size="small" disabled={idx === 0} onClick={() => moveClip(idx, -1)}>
                                        <ArrowUpwardIcon sx={{ fontSize: 14 }} />
                                    </IconButton>
                                    <IconButton size="small" disabled={idx === clips.length - 1} onClick={() => moveClip(idx, 1)}>
                                        <ArrowDownwardIcon sx={{ fontSize: 14 }} />
                                    </IconButton>
                                    <IconButton
                                        size="small"
                                        color="warning"
                                        onClick={() => {
                                            setReplaceTargetId(clip.id);
                                            setRecorderOpen(true);
                                        }}
                                        title="Regrabar toma"
                                    >
                                        <MicIcon sx={{ fontSize: 14 }} />
                                    </IconButton>
                                    <IconButton size="small" color="error" onClick={() => removeClip(clip.id)}>
                                        <DeleteOutlineIcon sx={{ fontSize: 14 }} />
                                    </IconButton>
                                </Stack>
                            </Stack>
                            <AudioPreviewPlayer src={clip.url} compact />
                        </Box>
                    ))
                )}
            </Box>

            <Divider sx={{ my: 1.5 }} />

            <Stack spacing={1}>
                <Typography variant="caption" fontWeight={700} textAlign="right" color="text.secondary">
                    Duración Total Estimada: {formatSecs(totalDuration)}
                </Typography>

                <Button
                    variant="outlined"
                    startIcon={<MicIcon />}
                    onClick={() => {
                        setReplaceTargetId(null);
                        setRecorderOpen(true);
                    }}
                    fullWidth
                >
                    Grabar Nueva Toma
                </Button>

                <Button
                    variant="contained"
                    color="success"
                    startIcon={isStitching ? <CircularProgress size={16} color="inherit" /> : <CheckCircleIcon />}
                    disabled={clips.length === 0 || isStitching}
                    onClick={handleCompile}
                    fullWidth
                >
                    {isStitching ? 'Ensamblando...' : 'Ensamblar Pista Maestra'}
                </Button>
            </Stack>

            <AudioRecorderModal
                open={recorderOpen}
                defaultTitle={replaceTargetId ? 'Regrabación de Toma' : `Sección #${clips.length + 1}`}
                onClose={() => setRecorderOpen(false)}
                onAudioConfirmed={handleAudioConfirmed}
            />
        </Drawer>
    );
};
