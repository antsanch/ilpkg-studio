import React, { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { AudioStitcher } from '../../../Services/AudioStitcher';

interface AudioWaveformCanvasProps {
    audioBlobUrl: string | null;
    totalWidth: number;
    height?: number;
}

/**
 * Renderiza la forma de onda real del Master Audio en un <canvas> ligero
 * sincronizado con el ancho dinámico (zoomLevel * duration) del Timeline.
 */
export const AudioWaveformCanvas: React.FC<AudioWaveformCanvasProps> = ({
    audioBlobUrl,
    totalWidth,
    height = 28,
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const [peaks, setPeaks] = useState<number[]>([]);

    useEffect(() => {
        if (!audioBlobUrl) {
            setPeaks([]);
            return;
        }
        let cancelled = false;
        AudioStitcher.extractWaveformPeaks(audioBlobUrl, 480)
            .then((result) => {
                if (!cancelled) setPeaks(result);
            })
            .catch(() => {
                if (!cancelled) setPeaks([]);
            });

        return () => {
            cancelled = true;
        };
    }, [audioBlobUrl]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const width = Math.max(1, Math.floor(totalWidth));
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, width, height);
        const midY = height / 2;

        if (peaks.length === 0) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, midY);
            ctx.lineTo(width, midY);
            ctx.stroke();
            return;
        }

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
        ctx.lineWidth = 2;
        const step = 4;
        ctx.beginPath();
        for (let x = 0; x < width; x += step) {
            const idx = Math.min(peaks.length - 1, Math.floor((x / width) * peaks.length));
            const amp = Math.max(1.5, peaks[idx] * (midY - 2));
            ctx.moveTo(x, midY - amp);
            ctx.lineTo(x, midY + amp);
        }
        ctx.stroke();
    }, [peaks, totalWidth, height]);

    return (
        <Box sx={{ width: totalWidth, height, display: 'flex', alignItems: 'center', pointerEvents: 'none' }}>
            <canvas ref={canvasRef} style={{ display: 'block', width: totalWidth, height }} />
        </Box>
    );
};
