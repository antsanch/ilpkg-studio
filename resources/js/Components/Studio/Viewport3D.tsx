import React, { useRef, useEffect, useMemo, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import {
    Box,
    Paper,
    IconButton,
    ButtonGroup,
    Button,
    Tooltip,
    Chip,
} from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import GridOnIcon from '@mui/icons-material/GridOn';
import GridOffIcon from '@mui/icons-material/GridOff';
import StraightenIcon from '@mui/icons-material/Straighten';
import LayersIcon from '@mui/icons-material/Layers';
import TouchAppIcon from '@mui/icons-material/TouchApp';
import PanToolIcon from '@mui/icons-material/PanTool';
import { useStudioStore, CameraPose } from '../../Stores/useStudioStore';
import { AnatomyScene3D } from '../Common/AnatomyScene3D';
import {
    evaluateCameraAtTime,
    evaluateMeshStatesAtTime,
    evaluateActiveAnimationAtTime,
    evaluateActiveSlideAtTime,
} from '../../Services/TimelineEvaluator';
import { DynamicSlideOverlay, ActiveSlidePayload } from '../Player/DynamicSlideOverlay';

const PRESET_VIEWS: Record<string, CameraPose> = {
    Ant: { position: [0.0, 0.5, 4.5], target: [0, 0, 0] },
    Post: { position: [0.0, 0.5, -4.5], target: [0, 0, 0] },
    Lat: { position: [4.5, 0.5, 0.0], target: [0, 0, 0] },
    Sup: { position: [0.0, 4.5, 0.2], target: [0, 0, 0] },
};

function CameraSyncController({
    playbackPose,
    presetRequest,
}: {
    playbackPose: CameraPose | null;
    presetRequest: { pose: CameraPose; seq: number } | null;
}) {
    const { camera } = useThree();
    const controlsRef = useRef<any>(null);
    const isSyncingRef = useRef(false);
    const setCameraPose = useStudioStore((s) => s.setCameraPose);
    const isPlaying = useStudioStore((s) => s.isPlaying);

    const targetPose = playbackPose || presetRequest?.pose || null;

    useEffect(() => {
        if (!targetPose || !controlsRef.current) return;
        isSyncingRef.current = true;
        camera.position.set(...targetPose.position);
        controlsRef.current.target.set(...targetPose.target);
        controlsRef.current.update();
        isSyncingRef.current = false;
    }, [playbackPose, presetRequest?.seq, camera]);

    return (
        <OrbitControls
            ref={controlsRef}
            makeDefault
            dampingFactor={0.1}
            onChange={() => {
                if (isSyncingRef.current || isPlaying || !controlsRef.current) return;
                const pos = camera.position;
                const tgt = controlsRef.current.target;
                setCameraPose({
                    position: [pos.x, pos.y, pos.z],
                    target: [tgt.x, tgt.y, tgt.z],
                });
            }}
        />
    );
}

export const Viewport3D: React.FC = () => {
    const {
        manifest,
        showGrid,
        showAxes,
        showWireframe,
        setShowGrid,
        setShowAxes,
        setShowWireframe,
        activeTool,
        setActiveTool,
        captureCameraPose,
        cameraPose,
        setCameraPose,
        modelBlobUrl,
        meshStates,
        loadedStructures,
        selectedMeshNames,
        toggleMeshSelection,
        setLoadedStructures,
        lesson,
        currentTime,
        isPlaying,
        slideAssets,
    } = useStudioStore();

    const events = lesson?.timeline?.events || [];

    const effectiveMeshStates = useMemo(() => {
        if (!isPlaying && events.length === 0) return meshStates;
        if (isPlaying) {
            return evaluateMeshStatesAtTime(events, loadedStructures, currentTime);
        }
        return meshStates;
    }, [isPlaying, events, loadedStructures, currentTime, meshStates]);

    const playbackCameraPose = useMemo(() => {
        if (!isPlaying) return null;
        return evaluateCameraAtTime(events, currentTime);
    }, [isPlaying, events, currentTime]);

    const activeAnimation = useMemo(
        () => evaluateActiveAnimationAtTime(events, currentTime),
        [events, currentTime]
    );

    const activeSlidePayload: ActiveSlidePayload | null = useMemo(() => {
        const evt = evaluateActiveSlideAtTime(lesson, currentTime);
        if (!evt) return null;
        const asset = slideAssets[evt.payload?.slideId];
        if (!asset) return null;
        return {
            slideId: asset.id,
            mediaType: evt.payload?.mediaType || asset.mediaType,
            url: asset.url,
            title: evt.payload?.title || asset.title,
            layout: evt.payload?.layout || 'pip_bottom_right',
            transition: evt.payload?.transition || 'crossfade',
        };
    }, [lesson, currentTime, slideAssets]);

    const [presetRequest, setPresetRequest] = useState<{ pose: CameraPose; seq: number } | null>(null);

    const applyPresetView = (pose: CameraPose) => {
        setCameraPose(pose);
        setPresetRequest((prev) => ({ pose, seq: (prev?.seq || 0) + 1 }));
    };

    return (
        <Box sx={{ position: 'relative', width: '100%', height: '100%', bgcolor: '#060709', overflow: 'hidden' }}>
            <Box sx={{ position: 'absolute', top: 12, left: 12, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Button
                    variant="contained"
                    color="primary"
                    size="small"
                    startIcon={<VideocamIcon />}
                    onClick={() => captureCameraPose()}
                    sx={{
                        boxShadow: '0 4px 14px rgba(0,0,0,0.5)',
                        backdropFilter: 'blur(8px)',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                    }}
                >
                    Capturar Cámara (Ctrl+K)
                </Button>

                <Paper
                    elevation={4}
                    sx={{
                        p: 0.5,
                        display: 'flex',
                        gap: 0.5,
                        bgcolor: 'rgba(18, 21, 28, 0.85)',
                        backdropFilter: 'blur(8px)',
                        borderRadius: 1,
                    }}
                >
                    <ButtonGroup size="small" variant="text" sx={{ '& button': { px: 1, py: 0.3, fontSize: '0.7rem' } }}>
                        {Object.entries(PRESET_VIEWS).map(([label, pose]) => (
                            <Button key={label} onClick={() => applyPresetView(pose)}>
                                {label}
                            </Button>
                        ))}
                    </ButtonGroup>
                </Paper>
            </Box>

            <Paper
                elevation={4}
                sx={{
                    position: 'absolute',
                    top: 12,
                    right: 12,
                    zIndex: 10,
                    p: 0.5,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.5,
                    bgcolor: 'rgba(18, 21, 28, 0.85)',
                    backdropFilter: 'blur(8px)',
                    borderRadius: 1,
                }}
            >
                <Tooltip title="Modo Órbita 3D">
                    <IconButton size="small" color={activeTool === 'orbit' ? 'primary' : 'default'} onClick={() => setActiveTool('orbit')}>
                        <PanToolIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                </Tooltip>
                <Tooltip title="Modo Hotspot 3D">
                    <IconButton size="small" color={activeTool === 'hotspot' ? 'secondary' : 'default'} onClick={() => setActiveTool('hotspot')}>
                        <TouchAppIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                </Tooltip>
                <Tooltip title={showGrid ? 'Ocultar Cuadrícula' : 'Mostrar Cuadrícula'}>
                    <IconButton size="small" color={showGrid ? 'info' : 'default'} onClick={() => setShowGrid(!showGrid)}>
                        {showGrid ? <GridOnIcon sx={{ fontSize: 16 }} /> : <GridOffIcon sx={{ fontSize: 16 }} />}
                    </IconButton>
                </Tooltip>
                <Tooltip title={showAxes ? 'Ocultar Ejes' : 'Mostrar Ejes'}>
                    <IconButton size="small" color={showAxes ? 'warning' : 'default'} onClick={() => setShowAxes(!showAxes)}>
                        <StraightenIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                </Tooltip>
                <Tooltip title={showWireframe ? 'Desactivar Alambre' : 'Activar Alambre'}>
                    <IconButton size="small" color={showWireframe ? 'secondary' : 'default'} onClick={() => setShowWireframe(!showWireframe)}>
                        <LayersIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                </Tooltip>
            </Paper>

            <Box sx={{ position: 'absolute', bottom: 12, left: 12, zIndex: 10, pointerEvents: 'none' }}>
                <Chip
                    size="small"
                    label={`Cám: [${cameraPose.position.map((v) => v.toFixed(2)).join(', ')}]`}
                    sx={{
                        fontFamily: "'Roboto Mono', monospace",
                        fontSize: '0.68rem',
                        bgcolor: 'rgba(10, 10, 12, 0.75)',
                        backdropFilter: 'blur(4px)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                    }}
                />
            </Box>

            <DynamicSlideOverlay currentSlide={activeSlidePayload} />

            {!modelBlobUrl && loadedStructures.length === 0 && (
                <Box
                    sx={{
                        position: 'absolute',
                        top: '50%',
                        left: '50%',
                        transform: 'translate(-50%, -50%)',
                        zIndex: 8,
                        pointerEvents: 'none',
                        textAlign: 'center',
                    }}
                >
                    <Chip
                        label={
                            manifest
                                ? 'Proyecto vacío — Importa un Modelo 3D (.glb/.gltf) en Medios & 3D'
                                : 'Sin proyecto abierto — Pulsa Nuevo, Abrir o Demo'
                        }
                        sx={{
                            bgcolor: 'rgba(14, 17, 23, 0.82)',
                            border: '1px solid rgba(255,255,255,0.12)',
                            color: 'text.secondary',
                        }}
                    />
                </Box>
            )}

            <Canvas camera={{ position: [0.0, 1.2, 4.5], fov: 45 }} gl={{ antialias: true, alpha: true }}>
                <color attach="background" args={['#08090c']} />
                <ambientLight intensity={0.8} />
                <directionalLight position={[10, 15, 10]} intensity={1.2} />
                <directionalLight position={[-10, 10, -10]} intensity={0.5} />
                <pointLight position={[0, -5, 2]} intensity={0.3} />

                {showGrid && <gridHelper args={[20, 20, '#0288d1', '#1e293b']} position={[0, -1, 0]} />}
                {showAxes && <axesHelper args={[2]} />}

                <AnatomyScene3D
                    key={modelBlobUrl || 'empty'}
                    modelBlobUrl={modelBlobUrl}
                    meshStates={effectiveMeshStates}
                    selectedMeshNames={selectedMeshNames}
                    showWireframe={showWireframe}
                    activeAnimation={activeAnimation}
                    onStructuresDetected={(names, anims) => {
                        if (names.length > 0 && loadedStructures.length === 0) {
                            setLoadedStructures(names);
                        }
                        if (anims.length > 0) {
                            useStudioStore.setState({ modelAnimations: anims });
                        }
                    }}
                    onMeshClick={(name, multi) => toggleMeshSelection(name, multi)}
                />
                <CameraSyncController playbackPose={playbackCameraPose} presetRequest={presetRequest} />
            </Canvas>
        </Box>
    );
};
