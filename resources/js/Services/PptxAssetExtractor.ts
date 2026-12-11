import JSZip from 'jszip';
import { SlideAssetEntry } from '../Stores/useStudioStore';

/**
 * Extractor client-side alternativo para archivos .pptx cuando el servidor
 * de producción no dispone de LibreOffice. Extrae imágenes embebidas en ppt/media/.
 */
export class PptxAssetExtractor {
    public static async extractEmbeddedMedia(file: File): Promise<SlideAssetEntry[]> {
        const zip = await JSZip.loadAsync(file);
        const slides: SlideAssetEntry[] = [];
        const prefix = Date.now().toString(36);

        const mediaEntries = Object.entries(zip.files)
            .filter(([path, entry]) => !entry.dir && /^ppt\/media\/.+\.(png|jpe?g|webp|gif)$/i.test(path))
            .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));

        let index = 0;
        for (const [entryPath, entry] of mediaEntries) {
            index++;
            const blob = await entry.async('blob');
            const ext = entryPath.split('.').pop()?.toLowerCase() || 'png';
            const mimeType = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
            const id = `pptx_${prefix}_${String(index).padStart(3, '0')}`;
            const fileName = entryPath.split('/').pop() || `${id}.${ext}`;

            slides.push({
                id,
                title: fileName,
                path: `slides/${id}.${ext}`,
                mimeType,
                mediaType: 'image',
                blob,
                url: URL.createObjectURL(blob),
            });
        }

        return slides;
    }
}
