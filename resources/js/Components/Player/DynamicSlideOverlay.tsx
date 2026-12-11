import React, { useEffect, useRef } from 'react';
import { Box, Paper, Typography, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import gsap from 'gsap';
import { SlideLayoutPosition, SlideTransitionType } from '../../types/ilpkg-lesson';
import { SlideMediaType } from '../../types/ilpkg-manifest';

export interface ActiveSlidePayload {
    slideId: string;
    mediaType: SlideMediaType;
    url: string;
    title?: string;
    layout: SlideLayoutPosition;
    transition: SlideTransitionType;
}

interface DynamicSlideOverlayProps {
    currentSlide: ActiveSlidePayload | null;
    onDismiss?: () => void;
}

const LAYOUT_STYLES: Record<SlideLayoutPosition, Record<string, unknown>> = {
    pip_bottom_right: {
        position: 'absolute',
        bottom: 24,
        right: 24,
        width: { xs: 240, sm: 340 },
        maxHeight: 240,
    },
    pip_bottom_left: {
        position: 'absolute',
        bottom: 24,
        left: 24,
        width: { xs: 240, sm: 340 },
        maxHeight: 240,
    },
    side_panel_right: {
        position: 'absolute',
        top: 16,
        right: 16,
        bottom: 24,
        width: { xs: 280, sm: 380 },
    },
    full_screen: {
        position: 'absolute',
        inset: 16,
    },
};

/**
 * Overlay dinámico reutilizable en Studio y Player para diapositivas WebP/PNG,
 * SVG animados y videos diagnósticos MP4/WebM en bucle con transiciones GSAP.
 */
export const DynamicSlideOverlay: React.FC<DynamicSlideOverlayProps> = ({
    currentSlide,
    onDismiss,
}) => {
    const containerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!containerRef.current || !currentSlide) return;
        const el = containerRef.current;
        gsap.killTweensOf(el);

        switch (currentSlide.transition) {
            case 'slide_left':
                gsap.fromTo(el, { x: 100, opacity: 0 }, { x: 0, opacity: 1, duration: 0.55, ease: 'power3.out' });
                break;
            case 'zoom_dissolve':
                gsap.fromTo(el, { scale: 0.9, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'back.out(1.2)' });
                break;
            case 'crossfade':
            default:
                gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: 'power2.inOut' });
                break;
        }
    }, [currentSlide?.slideId, currentSlide?.transition]);

    if (!currentSlide || !currentSlide.url) return null;

    const layoutStyle = LAYOUT_STYLES[currentSlide.layout] || LAYOUT_STYLES.pip_bottom_right;

    return (
        <Box sx={{ ...layoutStyle, zIndex: 18 }}>
            <Paper
                ref={containerRef}
                elevation={8}
                sx={{
                    width: '100%',
                    height: '100%',
                    overflow: 'hidden',
                    borderRadius: 2.5,
                    bgcolor: 'rgba(14, 17, 23, 0.94)',
                    backdropFilter: 'blur(10px)',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    display: 'flex',
                    flexDirection: 'column',
                }}
            >
                {currentSlide.title && (
                    <Box
                        sx={{
                            px: 1.5,
                            py: 0.75,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                        }}
                    >
                        <Typography variant="caption" fontWeight={700} color="white" noWrap>
                            {currentSlide.title}
                        </Typography>
                        {onDismiss && (
                            <IconButton size="small" onClick={onDismiss} sx={{ color: 'text.secondary', p: 0.25 }}>
                                <CloseIcon fontSize="small" />
                            </IconButton>
                        )}
                    </Box>
                )}

                <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 1, minHeight: 0 }}>
                    {currentSlide.mediaType === 'image' && (
                        <Box
                            component="img"
                            src={currentSlide.url}
                            alt={currentSlide.title || 'Diapositiva'}
                            sx={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 1 }}
                        />
                    )}
                    {currentSlide.mediaType === 'video_loop' && (
                        <Box
                            component="video"
                            src={currentSlide.url}
                            autoPlay
                            loop
                            muted
                            playsInline
                            sx={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 1 }}
                        />
                    )}
                    {currentSlide.mediaType === 'animated_svg' && (
                        <Box
                            component="object"
                            data={currentSlide.url}
                            type="image/svg+xml"
                            sx={{ width: '100%', height: '100%', pointerEvents: 'none' }}
                        />
                    )}
                </Box>
            </Paper>
        </Box>
    );
};
