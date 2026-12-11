import { useState, useCallback } from 'react';
import { AudioClipItem, useStudioStore } from '../Stores/useStudioStore';
import { AudioStitcher } from '../Services/AudioStitcher';

/**
 * Hook para gestionar tomas de locución no destructivas sincronizadas con useStudioStore.
 */
export function useMultiClipManager() {
    const audioClips = useStudioStore((s) => s.audioClips);
    const setAudioClips = useStudioStore((s) => s.setAudioClips);
    const setMasterAudio = useStudioStore((s) => s.setMasterAudio);
    const [isStitching, setIsStitching] = useState(false);

    const addClip = useCallback((title: string, blob: Blob, duration: number, url?: string) => {
        const clipUrl = url || URL.createObjectURL(blob);
        const newClip: AudioClipItem = {
            id: `clip_${Date.now()}`,
            title: title || `Toma #${audioClips.length + 1}`,
            blob,
            url: clipUrl,
            duration,
        };
        setAudioClips([...audioClips, newClip]);
    }, [audioClips, setAudioClips]);

    const replaceClip = useCallback((clipId: string, newBlob: Blob, newDuration: number, newUrl?: string) => {
        const updated = audioClips.map((clip) => {
            if (clip.id !== clipId) return clip;
            try { URL.revokeObjectURL(clip.url); } catch (_) {}
            return {
                ...clip,
                blob: newBlob,
                url: newUrl || URL.createObjectURL(newBlob),
                duration: newDuration,
            };
        });
        setAudioClips(updated);
    }, [audioClips, setAudioClips]);

    const removeClip = useCallback((clipId: string) => {
        const target = audioClips.find((c) => c.id === clipId);
        if (target) {
            try { URL.revokeObjectURL(target.url); } catch (_) {}
        }
        setAudioClips(audioClips.filter((c) => c.id !== clipId));
    }, [audioClips, setAudioClips]);

    const moveClip = useCallback((index: number, direction: -1 | 1) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= audioClips.length) return;
        const copy = [...audioClips];
        const [item] = copy.splice(index, 1);
        copy.splice(targetIndex, 0, item);
        setAudioClips(copy);
    }, [audioClips, setAudioClips]);

    const importAudioFileAsClip = useCallback(async (file: File) => {
        const duration = await AudioStitcher.getAudioDuration(file);
        const url = URL.createObjectURL(file);
        addClip(file.name.replace(/\.[^.]+$/, ''), file, duration, url);
    }, [addClip]);

    const compileMasterAudio = useCallback(async (): Promise<{ blob: Blob; url: string; duration: number }> => {
        if (audioClips.length === 0) {
            throw new Error('No hay clips para compilar.');
        }

        setIsStitching(true);
        try {
            const masterBuffer = await AudioStitcher.concatenateClips(audioClips);
            const compiledBlob = AudioStitcher.bufferToWavBlob(masterBuffer);
            const compiledUrl = URL.createObjectURL(compiledBlob);
            const totalSecs = masterBuffer.duration;

            setMasterAudio(compiledBlob, compiledUrl, totalSecs, audioClips);
            return { blob: compiledBlob, url: compiledUrl, duration: totalSecs };
        } finally {
            setIsStitching(false);
        }
    }, [audioClips, setMasterAudio]);

    const totalDuration = audioClips.reduce((acc, c) => acc + c.duration, 0);

    return {
        clips: audioClips,
        totalDuration,
        isStitching,
        addClip,
        replaceClip,
        removeClip,
        moveClip,
        importAudioFileAsClip,
        compileMasterAudio,
    };
}
