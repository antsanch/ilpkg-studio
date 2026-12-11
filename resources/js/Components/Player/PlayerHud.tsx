import React from 'react';
import {
    Paper,
    Stack,
    IconButton,
    Box,
    Slider,
    Typography,
    Tooltip,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import LockIcon from '@mui/icons-material/Lock';
import ViewInArIcon from '@mui/icons-material/ViewInAr';
import PhotoLibraryIcon from '@mui/icons-material/PhotoLibrary';

interface PlayerHudProps {
    isPlaying: boolean;
    currentTime: number;
    duration: number;
    checkpoints: any[];
    answeredCheckpointIds: Set<string>;
    attemptPassed?: boolean;
    viewMode2D: boolean;
    onTogglePlay: () => void;
    onSeek: (time: number) => void;
    onToggleViewMode2D: () => void;
}

export const PlayerHud: React.FC<PlayerHudProps> = ({
    isPlaying,
    currentTime,
    duration,
    checkpoints,
    answeredCheckpointIds,
    attemptPassed,
    viewMode2D,
    onTogglePlay,
    onSeek,
    onToggleViewMode2D,
}) => {
    const firstLockedCheckpoint = !attemptPassed
        ? [...checkpoints]
            .sort((a, b) => a.timestamp - b.timestamp)
            .find((cp) => !answeredCheckpointIds.has(cp.id))
        : null;

    const maxAllowedTime = firstLockedCheckpoint ? firstLockedCheckpoint.timestamp : duration;

    const handleSliderChange = (_: Event, val: number | number[]) => {
        const target = Array.isArray(val) ? val[0] : val;
        onSeek(Math.min(target, maxAllowedTime));
    };

    return (
        <Paper
            elevation={8}
            sx={{
                position: 'absolute',
                bottom: 24,
                left: '50%',
                transform: 'translateX(-50%)',
                width: '90%',
                maxWidth: 840,
                p: 1.5,
                bgcolor: 'rgba(18, 21, 28, 0.92)',
                backdropFilter: 'blur(12px)',
                borderRadius: 3,
                border: '1px solid rgba(255,255,255,0.12)',
                zIndex: 20,
            }}
        >
            <Stack direction="row" alignItems="center" spacing={2}>
                <IconButton color="primary" onClick={onTogglePlay}>
                    {isPlaying ? <PauseIcon /> : <PlayArrowIcon />}
                </IconButton>

                <Box sx={{ flexGrow: 1, position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <Slider
                        size="small"
                        value={currentTime}
                        min={0}
                        max={duration > 0 ? duration : 1}
                        step={0.1}
                        onChange={handleSliderChange}
                        sx={{ color: 'primary.main' }}
                    />

                    {checkpoints.map((cp: any) => {
                        const leftPercent = duration > 0 ? (cp.timestamp / duration) * 100 : 0;
                        const isPassed = answeredCheckpointIds.has(cp.id) || attemptPassed;
                        const key = cp.id ? `hud-cp-${cp.id}` : `hud-cp-${cp.timestamp}`;

                        return (
                            <Box
                                key={key}
                                sx={{
                                    position: 'absolute',
                                    left: `${leftPercent}%`,
                                    top: -2,
                                    transform: 'translateX(-50%)',
                                    width: 16,
                                    height: 16,
                                    borderRadius: '50%',
                                    bgcolor: isPassed ? 'success.main' : 'error.main',
                                    border: '2px solid #12151c',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    pointerEvents: 'none',
                                }}
                            >
                                {!isPassed && <LockIcon sx={{ fontSize: 9, color: '#fff' }} />}
                            </Box>
                        );
                    })}
                </Box>

                <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: 90, textAlign: 'right', fontFamily: 'monospace' }}>
                    {new Date(currentTime * 1000).toISOString().substring(14, 19)} /{' '}
                    {new Date(duration * 1000).toISOString().substring(14, 19)}
                </Typography>

                <Tooltip title={viewMode2D ? 'Cambiar a Modo 3D (Modo A)' : 'Cambiar a Fallback 2D (Modo B)'}>
                    <IconButton size="small" color={viewMode2D ? 'warning' : 'default'} onClick={onToggleViewMode2D}>
                        {viewMode2D ? <ViewInArIcon fontSize="small" /> : <PhotoLibraryIcon fontSize="small" />}
                    </IconButton>
                </Tooltip>
            </Stack>
        </Paper>
    );
};
