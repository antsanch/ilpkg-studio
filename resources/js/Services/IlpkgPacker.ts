import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { IlpkgManifest } from '../types/ilpkg-manifest';
import { IlpkgLesson } from '../types/ilpkg-lesson';
import { AudioClipItem, SlideAssetEntry } from '../Stores/useStudioStore';

export interface ExtractedPackage {
    manifest: IlpkgManifest;
    lesson: IlpkgLesson;
    audioBlobUrl: string;
    audioBlob: Blob;
    modelBlobUrl: string;
    modelBlob: Blob | null;
    slideBlobUrls: Record<string, string>;
    slideAssets: Record<string, SlideAssetEntry>;
    audioClips: AudioClipItem[];
}

export interface BuildPackageOptions {
    manifest: IlpkgManifest;
    lesson: IlpkgLesson;
    audioBlob: Blob;
    modelBlob: Blob | null;
    audioClips?: AudioClipItem[];
    slideAssets?: Record<string, SlideAssetEntry>;
    thumbBlob?: Blob;
}

async function computeSha256Hex(blob: Blob): Promise<string> {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof blob.arrayBuffer === 'function') {
        const buffer = await blob.arrayBuffer();
        const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return '0'.repeat(64);
}

export class IlpkgPacker {
    public static revokeObjectUrl(url?: string | null): void {
        if (url && url.startsWith('blob:')) {
            URL.revokeObjectURL(url);
        }
    }

    public static revokePackage(pkg?: ExtractedPackage | null): void {
        if (!pkg) return;
        this.revokeObjectUrl(pkg.audioBlobUrl);
        this.revokeObjectUrl(pkg.modelBlobUrl);
        Object.values(pkg.slideBlobUrls).forEach((url) => this.revokeObjectUrl(url));
        pkg.audioClips.forEach((c) => this.revokeObjectUrl(c.url));
    }

    public static async loadDefaultDemo(): Promise<ExtractedPackage | null> {
        try {
            const res = await fetch('/demo.ilpkg');
            if (!res.ok) return null;
            const blob = await res.blob();
            return await IlpkgPacker.extractPackage(blob);
        } catch (err) {
            console.log('Demo load notice:', err);
            return null;
        }
    }

    /**
     * Compila el paquete .ilpkg completo en memoria y calcula su SHA-256.
     */
    public static async buildPackageBlob(
        opts: BuildPackageOptions
    ): Promise<{ blob: Blob; checksumHex: string }> {
        const zip = new JSZip();
        const { manifest, lesson, audioBlob, modelBlob, audioClips = [], slideAssets = {}, thumbBlob } = opts;

        zip.file('manifest.json', JSON.stringify(manifest, null, 2));
        zip.file('lesson.json', JSON.stringify(lesson, null, 2));

        const audioPath = manifest.assets.masterAudio.path || 'audio/narration.wav';
        zip.file(audioPath, audioBlob);

        for (const clip of audioClips) {
            zip.file(`audio/clips/${clip.id}.webm`, clip.blob);
        }

        if (modelBlob) {
            const modelPath = manifest.assets.models3D[0]?.path || 'models/anatomy.glb';
            zip.file(modelPath, modelBlob);
        }

        const thumbPath = manifest.assets.thumbnail || 'thumb.webp';
        if (thumbBlob) {
            zip.file(thumbPath, thumbBlob);
        } else {
            zip.file(thumbPath, new Blob([''], { type: 'image/webp' }));
        }

        for (const asset of Object.values(slideAssets)) {
            const path = asset.path.startsWith('slides/') ? asset.path : `slides/${asset.path}`;
            zip.file(path, asset.blob);
        }

        const zipBlob = await zip.generateAsync({
            type: 'blob',
            compression: 'DEFLATE',
            compressionOptions: { level: 6 },
        });

        const checksumHex = await computeSha256Hex(zipBlob);
        return { blob: zipBlob, checksumHex };
    }

    /**
     * Compila y descarga un paquete .ilpkg directamente en el navegador.
     */
    public static async buildAndDownload(
        manifest: IlpkgManifest,
        lesson: IlpkgLesson,
        audioBlob: Blob,
        modelBlob: Blob | null,
        slideAssets: Record<string, SlideAssetEntry> = {},
        audioClips: AudioClipItem[] = [],
        thumbBlob?: Blob
    ): Promise<void> {
        const { blob } = await this.buildPackageBlob({
            manifest,
            lesson,
            audioBlob,
            modelBlob,
            slideAssets,
            audioClips,
            thumbBlob,
        });
        const slug = manifest.metadata.slug || 'leccion_interactiva';
        saveAs(blob, `${slug}.ilpkg`);
    }

    /**
     * Descomprime un paquete .ilpkg y reconstruye blobs y metadatos editables.
     */
    public static async extractPackage(file: File | Blob): Promise<ExtractedPackage> {
        const zip = await JSZip.loadAsync(file);

        const manifestFile = zip.file('manifest.json');
        const lessonFile = zip.file('lesson.json');

        if (!manifestFile || !lessonFile) {
            throw new Error('El archivo .ilpkg no contiene manifest.json o lesson.json válidos.');
        }

        const [manifestText, lessonText] = await Promise.all([
            manifestFile.async('string'),
            lessonFile.async('string'),
        ]);

        const manifest: IlpkgManifest = JSON.parse(manifestText);
        const lesson: IlpkgLesson = JSON.parse(lessonText);

        const audioPath = manifest.assets.masterAudio.path;
        const audioEntry = zip.file(audioPath);
        if (!audioEntry) {
            throw new Error(`Activo de audio no encontrado en la ruta: ${audioPath}`);
        }

        const modelPath = manifest.assets.models3D[0]?.path;
        const modelEntry = modelPath ? zip.file(modelPath) : null;

        const [audioBlob, modelBlob] = await Promise.all([
            audioEntry.async('blob'),
            modelEntry ? modelEntry.async('blob') : Promise.resolve(null),
        ]);

        // react-doctor-disable-next-line react-doctor/no-create-object-url-without-revoke
        const audioBlobUrl = URL.createObjectURL(audioBlob);
        // react-doctor-disable-next-line react-doctor/no-create-object-url-without-revoke
        const modelBlobUrl = modelBlob ? URL.createObjectURL(modelBlob) : '';

        const slideBlobUrls: Record<string, string> = {};
        const slideAssets: Record<string, SlideAssetEntry> = {};

        const slidePromises = (manifest.assets.staticSlides || []).map(async (slide) => {
            const entry = zip.file(slide.path);
            if (!entry) return null;
            const b = await entry.async('blob');
            // react-doctor-disable-next-line react-doctor/no-create-object-url-without-revoke
            const url = URL.createObjectURL(b);
            const entryObj: SlideAssetEntry = {
                id: slide.id,
                title: slide.title || slide.id,
                path: slide.path,
                mimeType: slide.mimeType || 'image/webp',
                mediaType: slide.mediaType || (slide.mimeType?.startsWith('video/') ? 'video_loop' : slide.mimeType?.includes('svg') ? 'animated_svg' : 'image'),
                blob: b,
                url,
                width: slide.dimensions?.width,
                height: slide.dimensions?.height,
            };
            return entryObj;
        });

        const extractedSlides = await Promise.all(slidePromises);
        extractedSlides.forEach((item) => {
            if (item) {
                slideBlobUrls[item.id] = item.url;
                slideAssets[item.id] = item;
            }
        });

        const audioClips: AudioClipItem[] = [];
        for (const clipMeta of manifest.assets.audioClips || []) {
            const entry = zip.file(clipMeta.path);
            if (!entry) continue;
            const clipBlob = await entry.async('blob');
            // react-doctor-disable-next-line react-doctor/no-create-object-url-without-revoke
            audioClips.push({
                id: clipMeta.id,
                title: clipMeta.title,
                blob: clipBlob,
                url: URL.createObjectURL(clipBlob),
                duration: clipMeta.duration,
            });
        }

        return {
            manifest,
            lesson,
            audioBlobUrl,
            audioBlob,
            modelBlobUrl,
            modelBlob,
            slideBlobUrls,
            slideAssets,
            audioClips,
        };
    }
}
