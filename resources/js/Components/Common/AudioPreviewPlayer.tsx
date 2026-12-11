import React, { useRef, useState, useEffect } from 'react';
import { Box, IconButton, Typography, LinearProgress } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';

interface AudioPreviewPlayerProps {
    src: string;
    label?: string;
    compact?: boolean;
}

function formatClock(sec: number): string {
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

/**
 * Reproductor compacto reutilizable para preescucha de grabaciones y clips.
 */
export const AudioPreviewPlayer: React.FC<AudioPreviewPlayerProps> = ({
    src,
    label,
    compact = false,
}) => {
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const [playing, setPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);

    useEffect(() => {
        setPlaying(false);
        setCurrentTime(0);
    }, [src]);

    const togglePlay = () => {
        if (!audioRef.current) return;
        if (playing) {
            audioRef.current.pause();
            setPlaying(false);
        } else {
            audioRef.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
        }
    };

    const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

    return (
        <Box
            sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                px: compact ? 1 : 1.5,
                py: compact ? 0.5 : 1,
                bgcolor: 'rgba(255,255,255,0.03)',
                borderRadius: 1.5,
                border: '1px solid rgba(255,255,255,0.08)',
            }}
        >
            <audio
                ref={audioRef}
                src={src}
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onEnded={() => setPlaying(false)}
            >
                <track kind="captions" />
            </audio>

            <IconButton size="small" color="primary" onClick={togglePlay}>
                {playing ? <PauseIcon fontSize="small" /> : <PlayArrowIcon fontSize="small" />}
            </IconButton>

            <Box sx={{ flex: 1, minWidth: 0 }}>
                {label && (
                    <Typography variant="caption" noWrap display="block" color="text.primary">
                        {label}
                    </Typography>
                )}
                <LinearProgress
                    variant="determinate"
                    value={progress}
                    sx={{ height: 4, borderRadius: 2, mt: label ? 0.3 : 0 }}
                />
            </Box>

            <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary', fontSize: '0.7rem' }}>
                {formatClock(currentTime)}/{formatClock(duration)}
            </Typography>
        </Box>
    );
};
