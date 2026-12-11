import { useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { useStudioStore } from '../Stores/useStudioStore';
import { IlpkgPacker } from '../Services/IlpkgPacker';

/**
 * Hook de auto-guardado en la nube con debounce (3s).
 * Envía JSON ligero para cambios de timeline/metadatos y adjunta .ilpkg completo
 * únicamente cuando cambiaron activos binarios (audio, modelo 3D, slides/videos).
 */
export function useCloudAutosave() {
    const {
        currentLessonId,
        manifest,
        lesson,
        isDirty,
        binaryVersion,
        masterAudioBlob,
        audioBlobUrl,
        modelFileBlob,
        modelBlobUrl,
        audioClips,
        slideAssets,
        setCurrentLessonId,
        setCloudSaveState,
        setIsDirty,
    } = useStudioStore();

    const lastSyncedBinaryRef = useRef<number>(0);
    const timerRef = useRef<number | null>(null);

    const saveNow = useCallback(async () => {
        if (!manifest || !lesson) return;
        setCloudSaveState('saving');

        try {
            let targetId = currentLessonId;
            if (!targetId) {
                const res = await axios.post('/api/lessons', {
                    title: manifest.metadata.title,
                    slug: `${manifest.metadata.slug || 'leccion'}-${Date.now().toString(36)}`,
                    description: manifest.metadata.description || '',
                });
                targetId = res.data.id;
                setCurrentLessonId(targetId);
            }

            const form = new FormData();
            form.append('title', manifest.metadata.title);
            form.append('manifest', JSON.stringify(manifest));
            form.append('lesson', JSON.stringify(lesson));

            if (binaryVersion !== lastSyncedBinaryRef.current) {
                let audioBlob = masterAudioBlob;
                if (!audioBlob && audioBlobUrl) {
                    audioBlob = await (await fetch(audioBlobUrl)).blob();
                }
                if (!audioBlob) {
                    audioBlob = new Blob([''], { type: 'audio/wav' });
                }

                let modelBlob = modelFileBlob;
                if (!modelBlob && modelBlobUrl) {
                    modelBlob = await (await fetch(modelBlobUrl)).blob();
                }

                const { blob } = await IlpkgPacker.buildPackageBlob({
                    manifest,
                    lesson,
                    audioBlob,
                    modelBlob,
                    audioClips,
                    slideAssets,
                });
                form.append('package_file', blob, `${manifest.metadata.slug || 'draft'}.ilpkg`);
                lastSyncedBinaryRef.current = binaryVersion;
            }

            const res = await axios.post(`/api/lessons/${targetId}/draft`, form);
            setCloudSaveState('saved', res.data.draft_saved_at || new Date().toISOString());
            setIsDirty(false);
        } catch {
            setCloudSaveState('error');
        }
    }, [
        currentLessonId,
        manifest,
        lesson,
        binaryVersion,
        masterAudioBlob,
        audioBlobUrl,
        modelFileBlob,
        modelBlobUrl,
        audioClips,
        slideAssets,
        setCurrentLessonId,
        setCloudSaveState,
        setIsDirty,
    ]);

    useEffect(() => {
        if (!isDirty || !manifest || !lesson || !currentLessonId) return;

        if (timerRef.current) {
            clearTimeout(timerRef.current);
        }

        timerRef.current = window.setTimeout(() => {
            saveNow();
        }, 3000);

        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, [isDirty, manifest, lesson, currentLessonId, binaryVersion, saveNow]);

    return { saveNow };
}
