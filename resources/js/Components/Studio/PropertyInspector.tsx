import React from 'react';
import { Box } from '@mui/material';
import { useStudioStore } from '../../Stores/useStudioStore';
import { CameraEventInspector } from './Inspector/CameraEventInspector';
import { CheckpointInspector } from './Inspector/CheckpointInspector';
import { SlideEventInspector } from './Inspector/SlideEventInspector';
import { ModelAnimationInspector } from './Inspector/ModelAnimationInspector';
import { EmptyInspector } from './Inspector/EmptyInspector';

export const PropertyInspector: React.FC = () => {
    const {
        lesson,
        selectedEventId,
        selectedCheckpointId,
    } = useStudioStore();

    const selectedEvent = lesson?.timeline?.events?.find((e) => e.id === selectedEventId);
    const selectedCheckpoint = lesson?.timeline?.checkpoints?.find((c) => c.id === selectedCheckpointId);

    const renderContent = () => {
        if (selectedEvent?.type === 'camera_transform') {
            return <CameraEventInspector event={selectedEvent} />;
        }
        if (selectedEvent?.type === 'slide_display') {
            return <SlideEventInspector event={selectedEvent} />;
        }
        if (selectedEvent?.type === 'model_animation') {
            return <ModelAnimationInspector event={selectedEvent} />;
        }
        if (selectedCheckpoint) {
            return <CheckpointInspector checkpoint={selectedCheckpoint} />;
        }
        return <EmptyInspector />;
    };

    return (
        <Box sx={{ height: '100%', display: 'flex' }}>
            {renderContent()}
        </Box>
    );
};
