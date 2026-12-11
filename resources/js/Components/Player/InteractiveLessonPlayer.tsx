import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
    Box,
    Stack,
    Alert,
    CircularProgress,
    Typography,
} from '@mui/material';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import axios from 'axios';
import { PlayerProps, PlayerCheckpointAnswer } from '../../types/ilpkg-player';
import { StaticAuditView } from './StaticAuditView';
import { CheckpointDialog } from './CheckpointDialog';
import { PlayerHud } from './PlayerHud';
import { AnatomyScene3D } from '../Common/AnatomyScene3D';
import { DynamicSlideOverlay, ActiveSlidePayload } from './DynamicSlideOverlay';
import { IlpkgPacker } from '../../Services/IlpkgPacker';
import {
    evaluateCameraAtTime,
    evaluateMeshStatesAtTime,
    evaluateActiveAnimationAtTime,
    evaluateActiveSlideAtTime,
} from '../../Services/TimelineEvaluator';
import { CameraPose, SlideAssetEntry } from '../../Stores/useStudioStore';

const DEFAULT_HISTORICAL_ANSWERS: PlayerCheckpointAnswer[] = [];

function PlayerCameraRig({ pose }: { pose: CameraPose | null }) {
    const { camera } = useThree();
    const controlsRef = useRef<any>(null);

    useEffect(() => {
        if (!pose || !controlsRef.current) return;
        camera.position.set(...pose.position);
        controlsRef.current.target.set(...pose.target);
        controlsRef.current.update();
    }, [pose, camera]);

    return <OrbitControls ref={controlsRef} makeDefault dampingFactor={0.1} />;
}

export const InteractiveLessonPlayer: React.FC<PlayerProps> = ({
    lesson,
    release,
    attempt,
    historicalAnswers = DEFAULT_HISTORICAL_ANSWERS,
    latestActiveRelease,
}) => {
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [activeCheckpoint, setActiveCheckpoint] = useState<any | null>(null);
    const [selectedOption, setSelectedOption] = useState<string | null>(null);
    const [viewMode2D, setViewMode2D] = useState(false);
    const answeredCheckpoints = useRef<Set<string>>(new Set());

    const [loadingPkg, setLoadingPkg] = useState(false);
    const [audioSrc, setAudioSrc] = useState<string | null>(release.audioUrl || null);
    const [modelSrc, setModelSrc] = useState<string | null>(release.modelUrl || null);
    const [slidesMap, setSlidesMap] = useState<Record<string, SlideAssetEntry>>(release.slideAssets || {});
    const [loadedManifest, setLoadedManifest] = useState<any>(release.manifest || null);
    const [loadedLesson, setLoadedLesson] = useState<any>(release.lessonData || null);

    // Si viene desde ruta /lessons/{id}/player con packagePath, extraer .ilpkg real
    useEffect(() => {
        if (release.audioUrl || !release.has3dAssets) return;
        const pkgUrl = release.packagePath
            ? (release.packagePath.startsWith('/') || release.packagePath.startsWith('http')
                ? release.packagePath
                : `/storage/${release.packagePath}`)
            : '/demo.ilpkg';

        let cancelled = false;
        setLoadingPkg(true);

        fetch(pkgUrl)
            .then((res) => (res.ok ? res : fetch('/demo.ilpkg')))
            .then((res) => res.blob())
            .then((blob) => IlpkgPacker.extractPackage(blob))
            .then((pkg) => {
                if (cancelled) {
                    IlpkgPacker.revokePackage(pkg);
                    return;
                }
                setAudioSrc(pkg.audioBlobUrl);
                setModelSrc(pkg.modelBlobUrl || null);
                setSlidesMap(pkg.slideAssets);
                setLoadedManifest(pkg.manifest);
                setLoadedLesson(pkg.lesson);
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoadingPkg(false);
            });

        return () => {
            cancelled = true;
        };
    }, [release.packagePath, release.audioUrl, release.has3dAssets]);

    // Sincronizar props cuando se usa en Studio Preview
    useEffect(() => {
        if (release.audioUrl !== undefined) setAudioSrc(release.audioUrl || null);
        if (release.modelUrl !== undefined) setModelSrc(release.modelUrl || null);
        if (release.slideAssets) setSlidesMap(release.slideAssets);
        if (release.manifest) setLoadedManifest(release.manifest);
        if (release.lessonData) setLoadedLesson(release.lessonData);
    }, [release.audioUrl, release.modelUrl, release.slideAssets, release.manifest, release.lessonData]);

    const duration = loadedLesson?.timeline?.duration || 120;
    const checkpoints = loadedLesson?.timeline?.checkpoints || [];
    const events = loadedLesson?.timeline?.events || [];
    const structures: string[] = loadedManifest?.assets?.models3D?.[0]?.structures || [];

    const checkCheckpointAt = (t: number) => {
        if (attempt?.passed) return;
        const hit = checkpoints.find(
            (chk: any) => Math.abs(chk.timestamp - t) < 0.35 && !answeredCheckpoints.current.has(chk.id)
        );
        if (hit) {
            audioRef.current?.pause();
            setIsPlaying(false);
            setActiveCheckpoint(hit);
        }
    };

    // Reloj fallback si no hay audio cargado en simulación
    useEffect(() => {
        if (audioSrc || !isPlaying) return;
        let lastTs = performance.now();
        let rafId = 0;

        const tick = (now: number) => {
            const dt = (now - lastTs) / 1000;
            lastTs = now;
            setCurrentTime((prev) => {
                const next = prev + dt;
                checkCheckpointAt(next);
                if (next >= duration) {
                    setIsPlaying(false);
                    return duration;
                }
                return next;
            });
            rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [audioSrc, isPlaying, duration]);

    const cameraPose = useMemo(() => evaluateCameraAtTime(events, currentTime), [events, currentTime]);
    const meshStates = useMemo(() => evaluateMeshStatesAtTime(events, structures, currentTime), [events, structures, currentTime]);
    const activeAnimation = useMemo(() => evaluateActiveAnimationAtTime(events, currentTime), [events, currentTime]);

    const activeSlidePayload: ActiveSlidePayload | null = useMemo(() => {
        const evt = evaluateActiveSlideAtTime(loadedLesson, currentTime);
        if (!evt) return null;
        const asset = slidesMap[evt.payload?.slideId];
        if (!asset) return null;
        return {
            slideId: asset.id,
            mediaType: evt.payload?.mediaType || asset.mediaType,
            url: asset.url,
            title: evt.payload?.title || asset.title,
            layout: viewMode2D ? 'full_screen' : (evt.payload?.layout || 'pip_bottom_right'),
            transition: evt.payload?.transition || 'crossfade',
        };
    }, [loadedLesson, currentTime, slidesMap, viewMode2D]);

    if (!release.has3dAssets) {
        return (
            <StaticAuditView
                lessonTitle={lesson.title}
                version={release.version}
                attempt={attempt}
                answers={historicalAnswers}
                isTombstoned={lesson.isDeleted}
            />
        );
    }

    const handleTimeUpdate = () => {
        if (!audioRef.current) return;
        const t = audioRef.current.currentTime;
        setCurrentTime(t);
        checkCheckpointAt(t);
    };

    const handleSeek = (time: number) => {
        setCurrentTime(time);
        if (audioRef.current) {
            audioRef.current.currentTime = time;
        }
    };

    const handleOptionSubmit = async () => {
        if (!activeCheckpoint || !selectedOption) return;
        const opt = activeCheckpoint.options?.find((o: any) => o.id === selectedOption);
        const isCorrect = !!opt?.isCorrect;

        try {
            await axios.post(`/checkpoints/${activeCheckpoint.id}/respond`, {
                lesson_package_release_id: release.id,
                attempt_id: attempt?.id,
                selected_option_id: selectedOption,
            });
        } catch {
            // Simulación local offline fallback
        }

        answeredCheckpoints.current.add(activeCheckpoint.id);
        setActiveCheckpoint(null);
        setSelectedOption(null);

        if (isCorrect) {
            audioRef.current?.play().catch(() => {});
            setIsPlaying(true);
        } else if (activeCheckpoint.rewindTimestamp !== undefined) {
            handleSeek(activeCheckpoint.rewindTimestamp);
            audioRef.current?.play().catch(() => {});
            setIsPlaying(true);
        }
    };

    const handleTogglePlay = () => {
        if (audioRef.current && audioSrc) {
            if (isPlaying) {
                audioRef.current.pause();
            } else {
                audioRef.current.play().catch(() => {});
            }
        }
        setIsPlaying(!isPlaying);
    };

    return (
        <Box sx={{ position: 'relative', width: '100%', height: '100%', flex: 1, minHeight: 360, bgcolor: '#08090c', overflow: 'hidden' }}>
            {audioSrc && (
                <audio
                    ref={audioRef}
                    src={audioSrc}
                    onTimeUpdate={handleTimeUpdate}
                    onEnded={() => setIsPlaying(false)}
                >
                    <track kind="captions" />
                </audio>
            )}

            <Box sx={{ position: 'absolute', top: 16, left: 16, right: 16, zIndex: 30, pointerEvents: 'none' }}>
                <Stack spacing={1} sx={{ pointerEvents: 'auto', maxWidth: 850, mx: 'auto' }}>
                    {lesson.isDeleted && (
                        <Alert severity="warning" variant="filled">
                            <strong>Lección Retirada:</strong> Estás visualizando una réplica histórica de consulta.
                        </Alert>
                    )}
                    {release.status === 'deprecated' && latestActiveRelease && (
                        <Alert severity="info" variant="filled">
                            Estás consultando la versión <strong>v{release.version}</strong>. Existe una versión más reciente.
                        </Alert>
                    )}
                </Stack>
            </Box>

            {loadingPkg && (
                <Box sx={{ position: 'absolute', inset: 0, zIndex: 40, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', bgcolor: 'rgba(8,9,12,0.85)' }}>
                    <CircularProgress />
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                        Desempaquetando lección interactiva...
                    </Typography>
                </Box>
            )}

            {viewMode2D ? (
                <Box sx={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#0b0e14' }}>
                    {!activeSlidePayload && (
                        <Typography variant="body2" color="text.secondary">
                            Modo 2D activo — Esperando diapositiva o video en la línea de tiempo...
                        </Typography>
                    )}
                </Box>
            ) : (
                <Canvas camera={{ position: [0, 1.5, 4.5], fov: 45 }}>
                    <color attach="background" args={['#08090c']} />
                    <ambientLight intensity={0.8} />
                    <directionalLight position={[10, 15, 10]} intensity={1.2} />
                    <directionalLight position={[-10, 10, -10]} intensity={0.5} />
                    <AnatomyScene3D
                        modelBlobUrl={modelSrc}
                        meshStates={meshStates}
                        activeAnimation={activeAnimation}
                    />
                    <PlayerCameraRig pose={isPlaying ? cameraPose : null} />
                </Canvas>
            )}

            <DynamicSlideOverlay currentSlide={activeSlidePayload} />

            <CheckpointDialog
                open={Boolean(activeCheckpoint)}
                checkpoint={activeCheckpoint}
                selectedOption={selectedOption}
                onOptionChange={setSelectedOption}
                onSubmit={handleOptionSubmit}
            />

            <PlayerHud
                isPlaying={isPlaying}
                currentTime={currentTime}
                duration={duration}
                checkpoints={checkpoints}
                answeredCheckpointIds={answeredCheckpoints.current}
                attemptPassed={attempt?.passed}
                viewMode2D={viewMode2D}
                onTogglePlay={handleTogglePlay}
                onSeek={handleSeek}
                onToggleViewMode2D={() => setViewMode2D(!viewMode2D)}
            />
        </Box>
    );
};
