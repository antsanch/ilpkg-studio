import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { SlideAssetEntry } from '../Stores/useStudioStore';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * Extractor client-side de diapositivas desde PDF usando PDF.js + Canvas WebP.
 * Funciona 100% en navegador sin depender de LibreOffice ni carga al servidor.
 */
export class PdfSlideExtractor {
    public static async extractSlides(file: File): Promise<SlideAssetEntry[]> {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const slides: SlideAssetEntry[] = [];
        const prefix = Date.now().toString(36);

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
            const page = await pdf.getPage(pageNum);
            const viewport = page.getViewport({ scale: 1.5 });

            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            if (!ctx) continue;

            canvas.width = viewport.width;
            canvas.height = viewport.height;

            await page.render({ canvasContext: ctx, viewport, canvas }).promise;

            const blob = await new Promise<Blob>((resolve, reject) => {
                canvas.toBlob(
                    (b) => (b ? resolve(b) : reject(new Error('No se pudo renderizar página PDF a WebP'))),
                    'image/webp',
                    0.88
                );
            });

            const pad = String(pageNum).padStart(3, '0');
            const id = `slide_${prefix}_${pad}`;
            slides.push({
                id,
                title: `${file.name.replace(/\.pdf$/i, '')} - Pág. ${pageNum}`,
                path: `slides/${id}.webp`,
                mimeType: 'image/webp',
                mediaType: 'image',
                blob,
                url: URL.createObjectURL(blob),
                width: Math.round(viewport.width),
                height: Math.round(viewport.height),
            });
        }

        return slides;
    }
}
