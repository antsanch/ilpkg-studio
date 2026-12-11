import React, { useState } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Box,
    Typography,
    Button,
    IconButton,
    LinearProgress,
    Stack,
    Alert,
    TextField,
} from '@mui/material';
import MicIcon from '@mui/icons-material/Mic';
import StopIcon from '@mui/icons-material/Stop';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ReplayIcon from '@mui/icons-material/Replay';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useAudioRecorder } from '../../../Hooks/useAudioRecorder';
import { AudioPreviewPlayer } from '../../Common/AudioPreviewPlayer';

interface AudioRecorderModalProps {
    open: boolean;
    defaultTitle?: string;
    onClose: () => void;
    onAudioConfirmed: (title: string, audioBlob: Blob, audioUrl: string, durationSeconds: number) => void;
}

function formatTimer(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${ms}`;
}

/**
 * Modal de grabación de voz en navegador con VU Meter y preescucha integrada.
 */
export const AudioRecorderModal: React.FC<AudioRecorderModalProps> = ({
    open,
    defaultTitle = 'Nueva Toma',
    onClose,
    onAudioConfirmed,
}) => {
    const [title, setTitle] = useState(defaultTitle);
    const {
        status,
        elapsedTime,
        audioBlob,
        audioUrl,
        volumeLevel,
        startRecording,
        pauseRecording,
        resumeRecording,
        stopRecording,
        resetRecording,
        error,
    } = useAudioRecorder();

    const handleConfirm = () => {
        if (audioBlob && audioUrl) {
            onAudioConfirmed(title.trim() || defaultTitle, audioBlob, audioUrl, elapsedTime);
            onClose();
        }
    };

    const handleClose = () => {
        resetRecording();
        onClose();
    };

    return (
        <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <MicIcon color="primary" />
                Grabar Narración Clínica
            </DialogTitle>

            <DialogContent dividers>
                {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

                <TextField
                    label="Nombre de la Toma"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    size="small"
                    fullWidth
                    sx={{ mb: 2 }}
                />

                <Box sx={{ textAlign: 'center', py: 2 }}>
                    <Typography
                        variant="h2"
                        sx={{
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            color: status === 'recording' ? 'error.main' : 'text.primary',
                            letterSpacing: 2,
                        }}
                    >
                        {formatTimer(elapsedTime)}
                    </Typography>

                    <Box sx={{ width: '80%', mx: 'auto', mt: 2 }}>
                        <Typography variant="caption" color="text.secondary">
                            Nivel de Micrófono (VU)
                        </Typography>
                        <LinearProgress
                            variant="determinate"
                            value={volumeLevel * 100}
                            color={volumeLevel > 0.85 ? 'error' : volumeLevel > 0.5 ? 'warning' : 'success'}
                            sx={{ height: 10, borderRadius: 5 }}
                        />
                    </Box>

                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                        {status === 'recording' && 'Grabando audio 48 kHz Opus...'}
                        {status === 'paused' && 'Grabación en pausa'}
                        {status === 'stopped' && 'Grabación finalizada. Preescucha antes de guardar.'}
                        {status === 'idle' && 'Presiona Grabar para iniciar la locución.'}
                    </Typography>

                    <Stack direction="row" spacing={2} justifyContent="center" alignItems="center" sx={{ mt: 3 }}>
                        {status === 'idle' && (
                            <Button
                                variant="contained"
                                color="error"
                                startIcon={<MicIcon />}
                                onClick={startRecording}
                                sx={{ borderRadius: 6, px: 3 }}
                            >
                                Comenzar a Grabar
                            </Button>
                        )}

                        {status === 'recording' && (
                            <>
                                <IconButton color="warning" onClick={pauseRecording}>
                                    <PauseIcon />
                                </IconButton>
                                <Button variant="contained" color="error" startIcon={<StopIcon />} onClick={stopRecording}>
                                    Detener
                                </Button>
                            </>
                        )}

                        {status === 'paused' && (
                            <>
                                <IconButton color="success" onClick={resumeRecording}>
                                    <PlayArrowIcon />
                                </IconButton>
                                <Button variant="contained" color="error" startIcon={<StopIcon />} onClick={stopRecording}>
                                    Detener
                                </Button>
                            </>
                        )}

                        {status === 'stopped' && (
                            <Button variant="outlined" color="inherit" startIcon={<ReplayIcon />} onClick={resetRecording}>
                                Grabar de Nuevo
                            </Button>
                        )}
                    </Stack>

                    {status === 'stopped' && audioUrl && (
                        <Box sx={{ mt: 3 }}>
                            <AudioPreviewPlayer src={audioUrl} label="Preescucha de grabación" />
                        </Box>
                    )}
                </Box>
            </DialogContent>

            <DialogActions sx={{ p: 2 }}>
                <Button onClick={handleClose} color="inherit">Cancelar</Button>
                <Button
                    variant="contained"
                    color="primary"
                    startIcon={<CheckCircleIcon />}
                    disabled={status !== 'stopped' || !audioBlob}
                    onClick={handleConfirm}
                >
                    Guardar Toma
                </Button>
            </DialogActions>
        </Dialog>
    );
};
