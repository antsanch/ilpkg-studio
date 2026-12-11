import React, { useRef, useState } from 'react';
import {
    AppBar,
    Toolbar,
    Typography,
    Box,
    Button,
    Chip,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    IconButton,
    CircularProgress,
} from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import EditIcon from '@mui/icons-material/Edit';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import DownloadIcon from '@mui/icons-material/Download';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import ScienceIcon from '@mui/icons-material/Science';
import UndoIcon from '@mui/icons-material/Undo';
import RedoIcon from '@mui/icons-material/Redo';
import NoteAddIcon from '@mui/icons-material/NoteAdd';
import CloseIcon from '@mui/icons-material/Close';
import MicIcon from '@mui/icons-material/Mic';
import CollectionsIcon from '@mui/icons-material/Collections';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import CloudSyncIcon from '@mui/icons-material/CloudSync';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import CloudQueueIcon from '@mui/icons-material/CloudQueue';
import axios from 'axios';
import { NewProjectOptions, useStudioStore } from '../../Stores/useStudioStore';
import { useCloudAutosave } from '../../Hooks/useCloudAutosave';
import { IlpkgPacker } from '../../Services/IlpkgPacker';
import { ValidationDialog } from './ValidationDialog';
import { NewProjectDialog } from './NewProjectDialog';
import { ConfirmActionDialog } from '../Common/ConfirmActionDialog';
import { AudioClipsDrawer } from './Audio/AudioClipsDrawer';
import { MediaLibraryDrawer } from './Media/MediaLibraryDrawer';
import { PublishReleaseDialog } from './PublishReleaseDialog';
import { CloudProjectsDialog } from './CloudProjectsDialog';

interface TopBarProps {
    lessonId?: string;
    canPublish?: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({ lessonId, canPublish = true }) => {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [validationModalOpen, setValidationModalOpen] = useState(false);
    const [newProjectOpen, setNewProjectOpen] = useState(false);
    const [audioDrawerOpen, setAudioDrawerOpen] = useState(false);
    const [mediaDrawerOpen, setMediaDrawerOpen] = useState(false);
    const [publishOpen, setPublishOpen] = useState(false);
    const [cloudProjectsOpen, setCloudProjectsOpen] = useState(false);
    const [confirmAction, setConfirmAction] = useState<'new' | 'close' | null>(null);
    const [isExporting, setIsExporting] = useState(false);

    const { saveNow } = useCloudAutosave();

    const {
        currentLessonId,
        cloudSaveStatus,
        lastSavedAt,
        manifest,
        lesson,
        isDirty,
        activeEditorMode,
        setActiveEditorMode,
        undoStack,
        redoStack,
        undo,
        redo,
        validatePackage,
        loadPackageData,
        createNewProject,
        closeProject,
        setCurrentLessonId,
        setCloudSaveState,
        setIsDirty,
        audioBlobUrl,
        masterAudioBlob,
        audioClips,
        modelBlobUrl,
        modelFileBlob,
        slideAssets,
    } = useStudioStore();

    const validation = validatePackage();

    const handleCreateProject = async (opts: NewProjectOptions) => {
        createNewProject(opts);
        const state = useStudioStore.getState();
        if (!state.manifest || !state.lesson) return;
        setCloudSaveState('saving');
        try {
            const uniqueSlug = `${state.manifest.metadata.slug}-${Date.now().toString(36)}`;
            const createRes = await axios.post('/api/lessons', {
                title: state.manifest.metadata.title,
                slug: uniqueSlug,
                description: state.manifest.metadata.description || '',
            });
            const newId = createRes.data.id;
            setCurrentLessonId(newId);
            const draftRes = await axios.post(`/api/lessons/${newId}/draft`, {
                title: state.manifest.metadata.title,
                manifest: state.manifest,
                lesson: state.lesson,
            });
            setCloudSaveState('saved', draftRes.data.draft_saved_at);
            setIsDirty(false);
        } catch {
            setCloudSaveState('error');
        }
    };

    const handleLoadDemo = async () => {
        try {
            const extracted = await IlpkgPacker.loadDefaultDemo();
            if (!extracted) throw new Error('No se pudo cargar /demo.ilpkg');
            loadPackageData(extracted.manifest, extracted.lesson, extracted.audioBlobUrl, extracted.modelBlobUrl, {
                audioClips: extracted.audioClips,
                masterAudioBlob: extracted.audioBlob,
                modelFileBlob: extracted.modelBlob,
                slideAssets: extracted.slideAssets,
            });
        } catch (err: any) {
            alert('Error al cargar paquete demo: ' + err.message);
        }
    };

    const handleFileOpen = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const extracted = await IlpkgPacker.extractPackage(file);
            loadPackageData(extracted.manifest, extracted.lesson, extracted.audioBlobUrl, extracted.modelBlobUrl, {
                audioClips: extracted.audioClips,
                masterAudioBlob: extracted.audioBlob,
                modelFileBlob: extracted.modelBlob,
                slideAssets: extracted.slideAssets,
            });
        } catch (err: any) {
            alert('Error al abrir paquete: ' + err.message);
        } finally {
            e.target.value = '';
        }
    };

    const handleExport = async () => {
        if (!manifest || !lesson) return;
        setIsExporting(true);
        try {
            let audioBlob = masterAudioBlob;
            if (!audioBlob && audioBlobUrl) {
                audioBlob = await (await fetch(audioBlobUrl)).blob();
            }
            if (!audioBlob) {
                audioBlob = new Blob(['dummy audio'], { type: 'audio/wav' });
            }

            let modelBlob = modelFileBlob;
            if (!modelBlob && modelBlobUrl) {
                modelBlob = await (await fetch(modelBlobUrl)).blob();
            }

            await IlpkgPacker.buildAndDownload(
                manifest,
                lesson,
                audioBlob,
                modelBlob,
                slideAssets,
                audioClips
            );
        } catch (err: any) {
            alert('Error al exportar paquete: ' + err.message);
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <AppBar
            position="static"
            elevation={0}
            sx={{ bgcolor: '#0e1117', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', zIndex: 10 }}
        >
            <Toolbar variant="dense" sx={{ minHeight: 48, px: 1.5, display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box sx={{
                            width: 24, height: 24, borderRadius: '4px', bgcolor: 'primary.main',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 800, fontSize: '0.75rem', color: '#fff',
                        }}>
                            IL
                        </Box>
                        <Typography variant="subtitle1" fontWeight={700} sx={{ color: '#fff', fontSize: '0.88rem', whiteSpace: 'nowrap' }}>
                            ILPKG Studio
                        </Typography>
                    </Box>

                    <Typography variant="body2" noWrap sx={{ color: 'text.secondary', borderLeft: '1px solid rgba(255,255,255,0.1)', pl: 1.5, maxWidth: 160 }}>
                        {manifest?.metadata?.title || 'Sin Proyecto'}
                    </Typography>

                    {manifest && (
                        <Tooltip title={currentLessonId ? 'Clic para guardar borrador en la nube ahora' : 'Clic para vincular y guardar en la nube'}>
                            <Chip
                                size="small"
                                icon={
                                    cloudSaveStatus === 'saving' ? <CloudSyncIcon /> :
                                        cloudSaveStatus === 'error' ? <CloudOffIcon /> : <CloudDoneIcon />
                                }
                                label={
                                    cloudSaveStatus === 'saving' ? 'Guardando...' :
                                        cloudSaveStatus === 'error' ? 'Error nube' :
                                            cloudSaveStatus === 'saved' && lastSavedAt ? `Nube ${new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` :
                                                currentLessonId ? 'Nube lista' : 'Solo local'
                                }
                                color={cloudSaveStatus === 'error' ? 'error' : cloudSaveStatus === 'saved' ? 'success' : 'default'}
                                variant="outlined"
                                onClick={() => saveNow()}
                                sx={{ height: 22, fontSize: '0.68rem', cursor: 'pointer' }}
                            />
                        </Tooltip>
                    )}
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Tooltip title="Deshacer (Ctrl+Z)">
                        <span>
                            <IconButton size="small" disabled={undoStack.length === 0} onClick={undo} sx={{ color: 'text.secondary' }}>
                                <UndoIcon fontSize="small" />
                            </IconButton>
                        </span>
                    </Tooltip>
                    <Tooltip title="Rehacer (Ctrl+Y)">
                        <span>
                            <IconButton size="small" disabled={redoStack.length === 0} onClick={redo} sx={{ color: 'text.secondary' }}>
                                <RedoIcon fontSize="small" />
                            </IconButton>
                        </span>
                    </Tooltip>

                    <ToggleButtonGroup
                        size="small"
                        value={activeEditorMode}
                        exclusive
                        onChange={(_, val) => val && setActiveEditorMode(val)}
                        sx={{
                            height: 28,
                            bgcolor: 'rgba(255,255,255,0.03)',
                            '& .MuiToggleButton-root': { px: 1.2, fontSize: '0.72rem', textTransform: 'none' },
                        }}
                    >
                        <ToggleButton value="edit"><EditIcon sx={{ fontSize: 14, mr: 0.5 }} /> Autoría</ToggleButton>
                        <ToggleButton value="preview"><PlayArrowIcon sx={{ fontSize: 14, mr: 0.5 }} /> Alumno</ToggleButton>
                    </ToggleButtonGroup>

                    <Button
                        size="small"
                        variant="outlined"
                        startIcon={<MicIcon />}
                        disabled={!manifest}
                        onClick={() => setAudioDrawerOpen(true)}
                        sx={{ height: 28, fontSize: '0.72rem', textTransform: 'none' }}
                    >
                        Audio
                    </Button>

                    <Button
                        size="small"
                        variant="outlined"
                        startIcon={<CollectionsIcon />}
                        disabled={!manifest}
                        onClick={() => setMediaDrawerOpen(true)}
                        sx={{ height: 28, fontSize: '0.72rem', textTransform: 'none' }}
                    >
                        Medios & 3D
                    </Button>

                    <Chip
                        size="small"
                        icon={validation.isValid ? <CheckCircleOutlineIcon /> : <ErrorOutlineIcon />}
                        label={validation.isValid ? 'Válido' : `${validation.errors.length} Err`}
                        color={validation.isValid ? 'success' : 'error'}
                        variant="outlined"
                        onClick={() => setValidationModalOpen(true)}
                        sx={{ height: 24, cursor: 'pointer' }}
                    />
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                    <input type="file" ref={fileInputRef} accept=".ilpkg,.zip" style={{ display: 'none' }} onChange={handleFileOpen} />

                    <Button
                        size="small"
                        variant="outlined"
                        startIcon={<NoteAddIcon />}
                        onClick={() => (isDirty ? setConfirmAction('new') : setNewProjectOpen(true))}
                        sx={{ height: 28, fontSize: '0.72rem', textTransform: 'none' }}
                    >
                        Nuevo
                    </Button>

                    <Button
                        size="small"
                        variant="outlined"
                        startIcon={<CloudQueueIcon />}
                        onClick={() => setCloudProjectsOpen(true)}
                        sx={{ height: 28, fontSize: '0.72rem', textTransform: 'none' }}
                    >
                        Proyectos
                    </Button>

                    <Button
                        size="small"
                        variant="outlined"
                        startIcon={<FolderOpenIcon />}
                        onClick={() => fileInputRef.current?.click()}
                        sx={{ height: 28, fontSize: '0.72rem', textTransform: 'none' }}
                    >
                        Abrir
                    </Button>

                    {manifest && (
                        <Tooltip title="Cerrar paquete">
                            <IconButton size="small" onClick={() => (isDirty ? setConfirmAction('close') : closeProject())} sx={{ color: 'text.secondary' }}>
                                <CloseIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                        </Tooltip>
                    )}

                    <Button
                        size="small"
                        variant="outlined"
                        startIcon={<ScienceIcon />}
                        onClick={handleLoadDemo}
                        sx={{ height: 28, fontSize: '0.72rem', textTransform: 'none' }}
                    >
                        Demo
                    </Button>

                    <Button
                        size="small"
                        variant="contained"
                        color="primary"
                        startIcon={isExporting ? <CircularProgress size={14} color="inherit" /> : <DownloadIcon />}
                        disabled={!manifest || isExporting}
                        onClick={handleExport}
                        sx={{ height: 28, fontSize: '0.72rem', textTransform: 'none' }}
                    >
                        .ilpkg
                    </Button>

                    {canPublish && (
                        <Button
                            size="small"
                            variant="contained"
                            color="success"
                            startIcon={<CloudUploadIcon />}
                            disabled={!manifest}
                            onClick={() => setPublishOpen(true)}
                            sx={{ height: 28, fontSize: '0.72rem', textTransform: 'none' }}
                        >
                            Publicar
                        </Button>
                    )}
                </Box>
            </Toolbar>

            <ValidationDialog open={validationModalOpen} onClose={() => setValidationModalOpen(false)} errors={validation.errors} />
            <NewProjectDialog open={newProjectOpen} onClose={() => setNewProjectOpen(false)} onCreate={handleCreateProject} />
            <AudioClipsDrawer open={audioDrawerOpen} onClose={() => setAudioDrawerOpen(false)} />
            <MediaLibraryDrawer open={mediaDrawerOpen} onClose={() => setMediaDrawerOpen(false)} />
            <CloudProjectsDialog open={cloudProjectsOpen} onClose={() => setCloudProjectsOpen(false)} />
            <PublishReleaseDialog open={publishOpen} lessonId={currentLessonId || lessonId} onClose={() => setPublishOpen(false)} />

            <ConfirmActionDialog
                open={confirmAction !== null}
                title={confirmAction === 'new' ? 'Crear Nuevo Proyecto' : 'Cerrar Paquete'}
                message="Hay cambios sin guardar en el proyecto actual. ¿Deseas descartarlos?"
                confirmColor="warning"
                onCancel={() => setConfirmAction(null)}
                onConfirm={() => {
                    const action = confirmAction;
                    setConfirmAction(null);
                    if (action === 'new') setNewProjectOpen(true);
                    if (action === 'close') closeProject();
                }}
            />
        </AppBar>
    );
};
