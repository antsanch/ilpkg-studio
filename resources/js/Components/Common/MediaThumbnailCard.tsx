import React from 'react';
import {
    Card,
    CardContent,
    Typography,
    Box,
    Chip,
    IconButton,
    Button,
    Stack,
    Tooltip,
} from '@mui/material';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ImageIcon from '@mui/icons-material/Image';
import VideocamIcon from '@mui/icons-material/Videocam';
import AnimationIcon from '@mui/icons-material/Animation';
import { SlideMediaType } from '../../types/ilpkg-manifest';

interface MediaThumbnailCardProps {
    id: string;
    title: string;
    url: string;
    mediaType: SlideMediaType;
    width?: number;
    height?: number;
    onInsertToTimeline: (id: string) => void;
    onDelete?: (id: string) => void;
}

const MEDIA_LABELS: Record<SlideMediaType, { label: string; icon: React.ReactNode }> = {
    image: { label: 'Lámina', icon: <ImageIcon sx={{ fontSize: 12 }} /> },
    video_loop: { label: 'Video Loop', icon: <VideocamIcon sx={{ fontSize: 12 }} /> },
    animated_svg: { label: 'SVG', icon: <AnimationIcon sx={{ fontSize: 12 }} /> },
};

/**
 * Tarjeta reutilizable de recurso visual (imagen, SVG o video) para la biblioteca de medios.
 */
export const MediaThumbnailCard: React.FC<MediaThumbnailCardProps> = ({
    id,
    title,
    url,
    mediaType,
    width,
    height,
    onInsertToTimeline,
    onDelete,
}) => {
    const meta = MEDIA_LABELS[mediaType];

    return (
        <Card
            variant="outlined"
            sx={{
                bgcolor: 'rgba(255,255,255,0.02)',
                borderColor: 'rgba(255,255,255,0.08)',
                overflow: 'hidden',
            }}
        >
            <Box
                sx={{
                    height: 96,
                    bgcolor: '#080a0f',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    position: 'relative',
                    overflow: 'hidden',
                }}
            >
                {mediaType === 'video_loop' ? (
                    <Box
                        component="video"
                        src={url}
                        muted
                        loop
                        playsInline
                        sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                ) : (
                    <Box
                        component="img"
                        src={url}
                        alt={title}
                        sx={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                )}
                <Chip
                    size="small"
                    icon={meta.icon as React.ReactElement}
                    label={meta.label}
                    sx={{
                        position: 'absolute',
                        top: 4,
                        left: 4,
                        height: 20,
                        fontSize: '0.65rem',
                        bgcolor: 'rgba(0,0,0,0.7)',
                    }}
                />
            </Box>

            <CardContent sx={{ p: 1, '&:last-child': { pb: 1 } }}>
                <Typography variant="caption" fontWeight={600} noWrap display="block">
                    {title}
                </Typography>
                {width && height && (
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                        {width}×{height}px
                    </Typography>
                )}

                <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.8 }}>
                    <Button
                        size="small"
                        variant="outlined"
                        startIcon={<AddCircleOutlineIcon />}
                        onClick={() => onInsertToTimeline(id)}
                        sx={{ flex: 1, fontSize: '0.68rem', textTransform: 'none', py: 0.25 }}
                    >
                        Al Timeline
                    </Button>
                    {onDelete && (
                        <Tooltip title="Eliminar recurso">
                            <IconButton size="small" color="error" onClick={() => onDelete(id)}>
                                <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    )}
                </Stack>
            </CardContent>
        </Card>
    );
};
