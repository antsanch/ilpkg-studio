import React from 'react';
import {
    Box,
    Typography,
    TextField,
    MenuItem,
    Button,
    Stack,
    Divider,
    FormControlLabel,
    Switch,
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AnimationIcon from '@mui/icons-material/Animation';
import { TimelineEvent } from '../../../types/ilpkg-lesson';
import { useStudioStore } from '../../../Stores/useStudioStore';

interface ModelAnimationInspectorProps {
    event: TimelineEvent;
}

/**
 * Inspector contextual para eventos de animación GLTF embebida.
 */
export const ModelAnimationInspector: React.FC<ModelAnimationInspectorProps> = ({ event }) => {
    const { updateTimelineEvent, deleteTimelineEvent, modelAnimations } = useStudioStore();
    const payload = event.payload || {};

    const updatePayload = (patch: Record<string, unknown>) => {
        updateTimelineEvent(event.id, {
            payload: { ...payload, ...patch },
        });
    };

    const availableClips = modelAnimations.length > 0 ? modelAnimations : [payload.clipName || 'animation_1'];

    return (
        <Box sx={{ width: 290, p: 2, borderLeft: '1px solid rgba(255,255,255,0.08)', bgcolor: '#0e1117', overflowY: 'auto' }}>
            <Stack direction="row" alignItems="center" spacing={1} mb={1.5}>
                <AnimationIcon color="info" fontSize="small" />
                <Typography variant="subtitle2" fontWeight={700}>
                    Animación 3D (GLTF)
                </Typography>
            </Stack>

            <Divider sx={{ mb: 2 }} />

            <Stack spacing={2}>
                <TextField
                    select
                    label="Clip de Animación"
                    size="small"
                    value={payload.clipName || availableClips[0]}
                    onChange={(e) => updatePayload({ clipName: e.target.value })}
                    fullWidth
                >
                    {availableClips.map((name) => (
                        <MenuItem key={name} value={name}>{name}</MenuItem>
                    ))}
                </TextField>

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
                        value={payload.duration ?? 5}
                        onChange={(e) => updatePayload({ duration: Math.max(0.5, Number(e.target.value)) })}
                        inputProps={{ step: 0.5, min: 0.5 }}
                        fullWidth
                    />
                </Stack>

                <TextField
                    label="Velocidad (Speed)"
                    type="number"
                    size="small"
                    value={payload.speed ?? 1.0}
                    onChange={(e) => updatePayload({ speed: Math.max(0.1, Number(e.target.value)) })}
                    inputProps={{ step: 0.1, min: 0.1, max: 4.0 }}
                    fullWidth
                />

                <FormControlLabel
                    control={
                        <Switch
                            checked={Boolean(payload.loop)}
                            onChange={(e) => updatePayload({ loop: e.target.checked })}
                            size="small"
                        />
                    }
                    label={<Typography variant="caption">Reproducir en Bucle (Loop)</Typography>}
                />

                <Divider />

                <Button
                    variant="outlined"
                    color="error"
                    size="small"
                    startIcon={<DeleteOutlineIcon />}
                    onClick={() => deleteTimelineEvent(event.id)}
                    fullWidth
                >
                    Eliminar Animación
                </Button>
            </Stack>
        </Box>
    );
};
