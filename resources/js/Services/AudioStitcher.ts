import { AudioClipItem } from '../Stores/useStudioStore';

/**
 * Motor client-side de concatenación no destructiva (OfflineAudioContext)
 * y extracción de picos para visualización de forma de onda en Canvas.
 */
export class AudioStitcher {
    /**
     * Concatena un arreglo ordenado de clips en un único AudioBuffer continuo sin pausas.
     */
    public static async concatenateClips(
        clips: AudioClipItem[],
        sampleRate: number = 48000
    ): Promise<AudioBuffer> {
        if (clips.length === 0) {
            throw new Error('No hay clips de audio para concatenar.');
        }

        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const tempCtx = new AudioCtx({ sampleRate });

        try {
            const decodedBuffers: AudioBuffer[] = await Promise.all(
                clips.map(async (clip) => {
                    const arrayBuffer = await clip.blob.arrayBuffer();
                    return await tempCtx.decodeAudioData(arrayBuffer);
                })
            );

            const totalLength = Math.max(1, decodedBuffers.reduce((acc, buf) => acc + buf.length, 0));
            const offlineCtx = new OfflineAudioContext(1, totalLength, sampleRate);

            let currentSampleOffset = 0;
            for (const buffer of decodedBuffers) {
                const source = offlineCtx.createBufferSource();
                source.buffer = buffer;
                source.connect(offlineCtx.destination);
                source.start(currentSampleOffset / sampleRate);
                currentSampleOffset += buffer.length;
            }

            return await offlineCtx.startRendering();
        } finally {
            await tempCtx.close().catch(() => {});
        }
    }

    /**
     * Convierte un AudioBuffer en un Blob WAV/PCM estándar (16-bit mono).
     */
    public static bufferToWavBlob(buffer: AudioBuffer): Blob {
        const numChannels = 1;
        const sampleRate = buffer.sampleRate;
        const bitDepth = 16;
        const channelData = buffer.getChannelData(0);
        const dataLength = channelData.length * (bitDepth / 8);
        const arrayBuffer = new ArrayBuffer(44 + dataLength);
        const view = new DataView(arrayBuffer);

        this.writeString(view, 0, 'RIFF');
        view.setUint32(4, 36 + dataLength, true);
        this.writeString(view, 8, 'WAVE');
        this.writeString(view, 12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, numChannels, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * numChannels * (bitDepth / 8), true);
        view.setUint16(32, numChannels * (bitDepth / 8), true);
        view.setUint16(34, bitDepth, true);
        this.writeString(view, 36, 'data');
        view.setUint32(40, dataLength, true);

        let offset = 44;
        for (let i = 0; i < channelData.length; i++) {
            const sample = Math.max(-1, Math.min(1, channelData[i]));
            view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
            offset += 2;
        }

        return new Blob([view], { type: 'audio/wav' });
    }

    /**
     * Calcula la duración real de un archivo/blob de audio usando Web Audio API.
     */
    public static async getAudioDuration(blob: Blob): Promise<number> {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        try {
            const arrayBuffer = await blob.arrayBuffer();
            const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
            return audioBuffer.duration;
        } finally {
            await ctx.close().catch(() => {});
        }
    }

    /**
     * Extrae picos normalizados (0.0 a 1.0) de un Audio URL/Blob para dibujar en Canvas.
     */
    public static async extractWaveformPeaks(audioUrl: string, buckets: number = 400): Promise<number[]> {
        const res = await fetch(audioUrl);
        if (!res.ok) return [];
        const arrayBuffer = await res.arrayBuffer();
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        try {
            const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
            const data = audioBuffer.getChannelData(0);
            const step = Math.max(1, Math.floor(data.length / buckets));
            const peaks: number[] = [];

            for (let i = 0; i < buckets; i++) {
                const start = i * step;
                let max = 0;
                for (let j = 0; j < step && start + j < data.length; j++) {
                    const val = Math.abs(data[start + j]);
                    if (val > max) max = val;
                }
                peaks.push(Math.min(1, max));
            }
            return peaks;
        } finally {
            await ctx.close().catch(() => {});
        }
    }

    private static writeString(view: DataView, offset: number, str: string): void {
        for (let i = 0; i < str.length; i++) {
            view.setUint8(offset + i, str.charCodeAt(i));
        }
    }
}
