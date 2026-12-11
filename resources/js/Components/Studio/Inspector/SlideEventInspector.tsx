import React from 'react';
import {
    Box,
    Typography,
    TextField,
    MenuItem,
    Button,
    Stack,
    Divider,
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SlideshowIcon from '@mui/icons-material/Slideshow';
import {
    TimelineEvent,
    SlideLayoutPosition,
    SlideTransitionType,
} from '../../../types/ilpkg-lesson';
import { useStudioStore } from '../../../Stores/useStudioStore';

interface SlideEventInspectorProps {
    event: TimelineEvent;
}

const LAYOUT_OPTIONS: { value: SlideLayoutPosition; label: string }[] = [
    { value: 'pip_bottom_right', label: 'PiP Inferior Derecha' },
    { value: 'pip_bottom_left', label: 'PiP Inferior Izquierda' },
    { value: 'side_panel_right', label: 'Panel Lateral Derecho' },
    { value: 'full_screen', label: 'Pantalla Completa' },
];

const TRANSITION_OPTIONS: { value: SlideTransitionType; label: string }[] = [
    { value: 'crossfade', label: 'Crossfade (Desvanecimiento)' },
    { value: 'slide_left', label: 'Slide Lateral' },
    { value: 'zoom_dissolve', label: 'Zoom Dissolve' },
];

/**
 * Inspector contextual para eventos de diapositivas, SVG y video loops.
 */
export const SlideEventInspector: React.FC<SlideEventInspectorProps> = ({ event }) => {
    const { updateTimelineEvent, deleteTimelineEvent } = useStudioStore();
    const payload = event.payload || {};

    const updatePayload = (patch: Record<string, unknown>) => {
        updateTimelineEvent(event.id, {
            payload: { ...payload, ...patch },
        });
    };

    return (
        <Box sx={{ width: 290, p: 2, borderLeft: '1px solid rgba(255,255,255,0.08)', bgcolor: '#0e1117', overflowY: 'auto' }}>
            <Stack direction="row" alignItems="center" spacing={1} mb={1.5}>
                <SlideshowIcon color="warning" fontSize="small" />
                <Typography variant="subtitle2" fontWeight={700}>
                    Diapositiva / Video
                </Typography>
            </Stack>

            <Divider sx={{ mb: 2 }} />

            <Stack spacing={2}>
                <TextField
                    label="Título en Pantalla"
                    size="small"
                    value={payload.title || ''}
                    onChange={(e) => updatePayload({ title: e.target.value })}
                    fullWidth
                />

                <Stack direction="row" spacing={1}>
                    <TextField
                        label="Inicio (s)"
                        type="number"
                        size="small"
                        value={event.timestamp}
                        onChange={(e) => updateTimelineEvent(event.id, { timestamp: Math.max(0, Number(e.target.value)) })}
                        inputProps={{ step: 0.5, min: 0 }}
                        fullWidth
                    />
                    <TextField
                        label="Duración (s)"
                        type="number"
                        size="small"
                        value={payload.duration ?? 10}
                        onChange={(e) => updatePayload({ duration: Math.max(0.5, Number(e.target.value)) })}
                        inputProps={{ step: 0.5, min: 0.5 }}
                        fullWidth
                    />
                </Stack>

                <TextField
                    select
                    label="Disposición (Layout)"
                    size="small"
                    value={payload.layout || 'pip_bottom_right'}
                    onChange={(e) => updatePayload({ layout: e.target.value })}
                    fullWidth
                >
                    {LAYOUT_OPTIONS.map((opt) => (
                        <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                    ))}
                </TextField>

                <TextField
                    select
                    label="Transición GSAP"
                    size="small"
                    value={payload.transition || 'crossfade'}
                    onChange={(e) => updatePayload({ transition: e.target.value })}
                    fullWidth
                >
                    {TRANSITION_OPTIONS.map((opt) => (
                        <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                    ))}
                </TextField>

                <Divider />

                <Button
                    variant="outlined"
                    color="error"
                    size="small"
                    startIcon={<DeleteOutlineIcon />}
                    onClick={() => deleteTimelineEvent(event.id)}
                    fullWidth
                >
                    Eliminar Evento
                </Button>
            </Stack>
        </Box>
    );
};
