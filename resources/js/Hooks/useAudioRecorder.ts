import { useState, useRef, useCallback, useEffect } from 'react';

export type RecordingStatus = 'idle' | 'recording' | 'paused' | 'stopped';

export interface AudioRecorderHook {
    status: RecordingStatus;
    elapsedTime: number;
    audioBlob: Blob | null;
    audioUrl: string | null;
    volumeLevel: number;
    startRecording: () => Promise<void>;
    pauseRecording: () => void;
    resumeRecording: () => void;
    stopRecording: () => void;
    resetRecording: () => void;
    error: string | null;
}

/**
 * Hook para grabación directa de voz en navegador con Web Audio API (VU Meter) y MediaRecorder.
 */
export function useAudioRecorder(): AudioRecorderHook {
    const [status, setStatus] = useState<RecordingStatus>('idle');
    const [elapsedTime, setElapsedTime] = useState(0);
    const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [volumeLevel, setVolumeLevel] = useState(0);
    const [error, setError] = useState<string | null>(null);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const animFrameRef = useRef<number | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const timerIntervalRef = useRef<number | null>(null);

    const updateVolume = useCallback(() => {
        if (!analyserRef.current) return;
        const buffer = new Uint8Array(analyserRef.current.fftSize);
        analyserRef.current.getByteTimeDomainData(buffer);

        let sum = 0;
        for (let i = 0; i < buffer.length; i++) {
            const x = (buffer[i] - 128) / 128;
            sum += x * x;
        }
        const rms = Math.sqrt(sum / buffer.length);
        setVolumeLevel(Math.min(rms * 4, 1.0));
        animFrameRef.current = requestAnimationFrame(updateVolume);
    }, []);

    const startRecording = async () => {
        setError(null);
        chunksRef.current = [];
        setElapsedTime(0);
        if (audioUrl) {
            try { URL.revokeObjectURL(audioUrl); } catch (_) {}
            setAudioUrl(null);
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                    channelCount: 1,
                    sampleRate: 48000,
                },
            });
            streamRef.current = stream;

            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            const ctx = new AudioCtx();
            audioContextRef.current = ctx;
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            analyserRef.current = analyser;
            updateVolume();

            const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus'
                : 'audio/webm';

            const recorder = new MediaRecorder(stream, { mimeType });
            mediaRecorderRef.current = recorder;

            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) {
                    chunksRef.current.push(e.data);
                }
            };

            recorder.onstop = () => {
                const finalBlob = new Blob(chunksRef.current, { type: mimeType });
                setAudioBlob(finalBlob);
                setAudioUrl(URL.createObjectURL(finalBlob));
                setStatus('stopped');
                setVolumeLevel(0);
                if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
            };

            recorder.start(250);
            setStatus('recording');

            const startTime = Date.now();
            timerIntervalRef.current = window.setInterval(() => {
                setElapsedTime((Date.now() - startTime) / 1000);
            }, 100);
        } catch (err: any) {
            setError(err?.message || 'No se pudo acceder al micrófono.');
            setStatus('idle');
        }
    };

    const pauseRecording = () => {
        if (mediaRecorderRef.current && status === 'recording') {
            mediaRecorderRef.current.pause();
            setStatus('paused');
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
        }
    };

    const resumeRecording = () => {
        if (mediaRecorderRef.current && status === 'paused') {
            mediaRecorderRef.current.resume();
            setStatus('recording');
            const baseTime = Date.now() - elapsedTime * 1000;
            timerIntervalRef.current = window.setInterval(() => {
                setElapsedTime((Date.now() - baseTime) / 1000);
            }, 100);
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current && (status === 'recording' || status === 'paused')) {
            mediaRecorderRef.current.stop();
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
            streamRef.current?.getTracks().forEach((track) => track.stop());
            audioContextRef.current?.close().catch(() => {});
        }
    };

    const resetRecording = () => {
        stopRecording();
        if (audioUrl) {
            try { URL.revokeObjectURL(audioUrl); } catch (_) {}
        }
        setAudioBlob(null);
        setAudioUrl(null);
        setElapsedTime(0);
        setStatus('idle');
        setVolumeLevel(0);
    };

    useEffect(() => {
        return () => {
            if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
            if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
            streamRef.current?.getTracks().forEach((t) => t.stop());
        };
    }, []);

    return {
        status,
        elapsedTime,
        audioBlob,
        audioUrl,
        volumeLevel,
        startRecording,
        pauseRecording,
        resumeRecording,
        stopRecording,
        resetRecording,
        error,
    };
}
