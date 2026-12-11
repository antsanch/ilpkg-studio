import React, { useEffect, useRef } from 'react';
import { Head } from '@inertiajs/react';
import { Box, ThemeProvider, CssBaseline } from '@mui/material';
import { studioTheme } from '../../Theme/studioTheme';
import { TopBar } from '../../Components/Studio/TopBar';
import { OutlinerPanel } from '../../Components/Studio/OutlinerPanel';
import { Viewport3D } from '../../Components/Studio/Viewport3D';
import { PropertyInspector } from '../../Components/Studio/PropertyInspector';
import { TimelinePanel } from '../../Components/Studio/TimelinePanel';
import { InteractiveLessonPlayer } from '../../Components/Player/InteractiveLessonPlayer';
import { useStudioStore } from '../../Stores/useStudioStore';
import { IlpkgPacker } from '../../Services/IlpkgPacker';

interface ILPKGStudioProps {
    initialLesson?: any;
    userPermissions?: string[];
}

export default function ILPKGStudio({ initialLesson, userPermissions }: ILPKGStudioProps) {
    const { 
        activeEditorMode, 
        manifest, 
        lesson, 
        loadPackageData,
        audioBlobUrl,
        modelBlobUrl,
        slideAssets,
    } = useStudioStore();

    const hasInitializedRef = useRef(false);

    // Cargar automáticamente el borrador en nube si existe, o el paquete demo al montar
    useEffect(() => {
        let isMounted = true;
        if (!hasInitializedRef.current && !manifest) {
            hasInitializedRef.current = true;

            const loadInitial = async () => {
                if (initialLesson?.draft_package_path) {
                    try {
                        const res = await fetch(`/storage/${initialLesson.draft_package_path}`);
                        if (res.ok) {
                            const pkg = await IlpkgPacker.extractPackage(await res.blob());
                            if (isMounted) {
                                loadPackageData(
                                    initialLesson.manifest_draft || pkg.manifest,
                                    initialLesson.lesson_draft || pkg.lesson,
                                    pkg.audioBlobUrl,
                                    pkg.modelBlobUrl,
                                    {
                                        lessonId: initialLesson.id,
                                        audioClips: pkg.audioClips,
                                        masterAudioBlob: pkg.audioBlob,
                                        modelFileBlob: pkg.modelBlob,
                                        slideAssets: pkg.slideAssets,
                                    }
                                );
                                return;
                            }
                        }
                    } catch {
                        // Fallback a demo
                    }
                }

                if (initialLesson?.manifest_draft && initialLesson?.lesson_draft) {
                    if (isMounted) {
                        loadPackageData(initialLesson.manifest_draft, initialLesson.lesson_draft, undefined, undefined, {
                            lessonId: initialLesson.id,
                        });
                        return;
                    }
                }

                const pkg = await IlpkgPacker.loadDefaultDemo();
                if (isMounted && pkg) {
                    loadPackageData(pkg.manifest, pkg.lesson, pkg.audioBlobUrl, pkg.modelBlobUrl, {
                        lessonId: initialLesson?.id || null,
                        audioClips: pkg.audioClips,
                        masterAudioBlob: pkg.audioBlob,
                        modelFileBlob: pkg.modelBlob,
                        slideAssets: pkg.slideAssets,
                    });
                }
            };

            loadInitial();
        }
        return () => {
            isMounted = false;
        };
    }, [manifest, loadPackageData, initialLesson]);

    return (
        <ThemeProvider theme={studioTheme}>
            <CssBaseline />
            <Head title={`ILPKG Studio - ${manifest?.metadata?.title || 'Estación de Trabajo'}`} />

            <Box
                sx={{
                    width: '100vw',
                    height: '100vh',
                    display: 'flex',
                    flexDirection: 'column',
                    bgcolor: 'background.default',
                    overflow: 'hidden',
                }}
            >
                {/* [A] Top Bar */}
                <TopBar
                    lessonId={initialLesson?.id}
                    canPublish={!userPermissions || userPermissions.includes('lessons.publish') || userPermissions.includes('lessons.create')}
                />

                {/* Zona Central: Cuadrantes B, C y D */}
                <Box
                    sx={{
                        flex: 1,
                        display: 'flex',
                        position: 'relative',
                        overflow: 'hidden',
                    }}
                >
                    {activeEditorMode === 'preview' && manifest && lesson ? (
                        /* Modo Simulación Alumno In-Situ */
                        <InteractiveLessonPlayer
                            lesson={{
                                id: initialLesson?.id || 'demo_id',
                                title: manifest.metadata.title,
                                slug: manifest.metadata.slug,
                            }}
                            release={{
                                id: initialLesson?.current_release?.id || 'rel_demo',
                                version: manifest.formatVersion,
                                status: 'active',
                                has3dAssets: true,
                                manifest: manifest,
                                lessonData: lesson,
                                audioUrl: audioBlobUrl || undefined,
                                modelUrl: modelBlobUrl || undefined,
                                slideAssets: slideAssets,
                            }}
                        />
                    ) : (
                        /* Modo Autoría Estándar (3 Cuadrantes) */
                        <>
                            {/* [B] Outliner */}
                            <OutlinerPanel />

                            {/* [C] 3D Viewport */}
                            <Box sx={{ flex: 1, height: '100%', position: 'relative' }}>
                                <Viewport3D />
                            </Box>

                            {/* [D] Property Inspector */}
                            <PropertyInspector />
                        </>
                    )}
                </Box>

                {/* [E] Timeline Multi-Pista */}
                <TimelinePanel />
            </Box>
        </ThemeProvider>
    );
}
