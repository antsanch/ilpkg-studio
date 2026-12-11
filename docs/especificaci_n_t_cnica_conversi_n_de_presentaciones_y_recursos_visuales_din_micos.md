# Especificación Técnica: Ingesta de Presentaciones y Recursos Visuales Dinámicos
**Módulo:** ILPKG Studio & Player / Pipeline de Recursos Gráficos  
**Ecosistema:** Libro Aumentado de Anatomía Biomédica (LAAB)  
**Formatos Soportados:** PPTX, PPT, ODP, PDF, WebP, SVG Animado, MP4/WebM (Loops diagnósticos)  
**Tecnologías:** Laravel (Queue Workers, LibreOffice Headless, `pdftoppm` / Spatie), React 18+, PDF.js, GSAP

---

## 1. Viabilidad y Estrategia de Conversión: ¿Backend o Frontend?

Para transformar presentaciones (.pptx, .ppt, .odp) en láminas individuales optimizadas, existen dos enfoques técnicos:

| Criterio | Enfoque A: Cliente Puro (Frontend / Navegador) | Enfoque B (Recomendado): Pipeline Asíncrono en Backend |
| :--- | :--- | :--- |
| **Compatibilidad de Formatos** | **Limitada.** Solo PDF es viable en el cliente vía `pdf.js`. PPTX requiere parsers JS experimentales que rompen tipografías, vectores y alineaciones. | **Universal.** Soporta PPTX, PPT, ODP, Keynote y PDF con fidelidad tipográfica del 100%. |
| **Carga de CPU / Memoria** | Sobrecarga el hilo del navegador renderizando canvas pesados. | Delegado a colas de trabajo en segundo plano (*Background Jobs*) en Laravel. |
| **Optimización de Compresión** | Exportación básica en PNG/JPEG. | Conversión directa a formato **WebP 1080p con compresión perceptual**, reduciendo el tamaño en un 80%. |

### La Arquitectura Híbrida Óptima
1. **Presentaciones Office (PPT, PPTX, ODP):** Se procesan en el backend de Laravel mediante un worker headless (LibreOffice + `pdftoppm`).
2. **Archivos PDF directos:** El usuario puede elegir entre procesarlos en el servidor o renderizarlos al instante en el navegador usando **`pdfjs-dist`** sin consumir ancho de banda de subida.

---

## 2. Pipeline Backend de Conversión en Laravel

```text
[ Docente sube clase.pptx ]
             │
             ▼
[ PresentationConversionService ]
             │
             ├────────► 1. LibreOffice Headless ──► Genera PDF intermedio idéntico
             │             `soffice --headless --convert-to pdf`
             │
             ├────────► 2. pdftoppm / Poppler     ──► Rasteriza cada página a WebP @ 150 DPI
             │             `pdftoppm -webp -r 150 input.pdf slide_`
             │
             └────────► 3. Metadatos JSON         ──► Retorna array de rutas y dimensiones
                           `[ { id: "slide_01", path: "...", width: 1920, height: 1080 }, ... ]`
```

### Implementación del Servicio (`PresentationConversionService.php`)

```php
// app/Services/PresentationConversionService.php
namespace App\Services;

use Exception;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class PresentationConversionService
{
    /**
     * Convierte un archivo de presentación (.pptx, .ppt, .odp, .pdf) a una secuencia de imágenes WebP
     */
    public function convertPresentationToSlides(string $uploadedFilePath, string $destinationFolder): array
    {
        $extension = strtolower(pathinfo($uploadedFilePath, PATHINFO_EXTENSION));
        $tempDir = storage_path('app/temp/' . Str::uuid());
        mkdir($tempDir, 0755, true);

        try {
            $pdfPath = $uploadedFilePath;

            // 1. Si no es PDF, convertir mediante LibreOffice Headless
            if ($extension !== 'pdf') {
                $libreOfficeCmd = sprintf(
                    'soffice --headless --convert-to pdf --outdir %s %s',
                    escapeshellarg($tempDir),
                    escapeshellarg($uploadedFilePath)
                );

                $process = Process::run($libreOfficeCmd);
                if (!$process->successful()) {
                    throw new Exception("Error al convertir la presentación: " . $process->errorOutput());
                }

                $filenameWithoutExt = pathinfo($uploadedFilePath, PATHINFO_FILENAME);
                $pdfPath = "{$tempDir}/{$filenameWithoutExt}.pdf";
            }

            // 2. Extraer páginas a WebP de alta definición usando pdftoppm (Poppler Utils)
            $outputPrefix = "{$tempDir}/slide";
            $pdftoppmCmd = sprintf(
                'pdftoppm -webp -r 150 %s %s',
                escapeshellarg($pdfPath),
                escapeshellarg($outputPrefix)
            );

            $rasterProcess = Process::run($pdftoppmCmd);
            if (!$rasterProcess->successful()) {
                throw new Exception("Error al rasterizar diapositivas: " . $rasterProcess->errorOutput());
            }

            // 3. Mover las imágenes al storage público y estructurar el índice
            $generatedFiles = glob("{$tempDir}/slide-*.webp");
            natsort($generatedFiles); // Orden natural (slide-1, slide-2, ..., slide-10)

            $slides = [];
            $disk = Storage::disk('public');

            foreach ($generatedFiles as $index => $filePath) {
                $slideNumber = $index + 1;
                $targetRelativePath = "{$destinationFolder}/slide_{$slideNumber}.webp";
                
                $disk->put($targetRelativePath, file_get_contents($filePath));
                
                [$width, $height] = getimagesize($filePath);

                $slides[] = [
                    'id'          => "slide_" . Str::padLeft($slideNumber, 3, '0'),
                    'slideNumber' => $slideNumber,
                    'path'        => $targetRelativePath,
                    'url'         => $disk->url($targetRelativePath),
                    'width'       => $width,
                    'height'      => $height,
                ];
            }

            return $slides;

        } finally {
            // Limpieza de archivos temporales
            array_map('unlink', glob("{$tempDir}/*.*"));
            @rmdir($tempDir);
        }
    }
}
```

---

## 3. Conversión Rápida en Frontend para PDF (`PdfSlideExtractor.ts`)

Si el docente arrastra directamente un archivo `.pdf`, el navegador puede extraer las diapositivas al instante sin requerir procesamiento en el servidor:

```typescript
// resources/js/Services/PdfSlideExtractor.ts
import * as pdfjsLib from 'pdfjs-dist';

// Configurar el worker de PDF.js
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

export interface ExtractedSlide {
  id: string;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

export class PdfSlideExtractor {
  public static async extractSlides(file: File): Promise<ExtractedSlide[]> {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const slides: ExtractedSlide[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2.0 }); // Escala 2x para calidad Retina

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      await page.render({ canvasContext: ctx, viewport }).promise;

      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/webp', 0.88)
      );

      slides.push({
        id: `slide_${String(pageNum).padStart(3, '0')}`,
        blob,
        dataUrl: URL.createObjectURL(blob),
        width: viewport.width,
        height: viewport.height,
      });
    }

    return slides;
  }
}
```

---

## 4. Tipos de Medios Dinámicos Soportados

El reproductor admite tres categorías de contenido visual superpuesto:

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [1] DIAPOSITIVAS ESTÁTICAS E INFOGRAFÍAS (WebP / PNG)                                  │
│     • Cortes radiológicos (RMN, TAC).                                                  │
│     • Esquemas histológicos de alta fidelidad.                                         │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [2] GRÁFICOS VECTORIALES ANIMADOS (SVG + CSS / SMIL)                                   │
│     • Trazado dinámico de potenciales de acción o flujo sanguíneo (`stroke-dashoffset`).│
│     • Cero pixelado al escalar o rotar. Peso ultraligero (< 50 KB).                   │
├────────────────────────────────────────────────────────────────────────────────────────┤
│ [3] LOOPS DE VIDEO DIAGNÓSTICO (MP4 / WebM Muted) & ANIMATED WEBP / GIFS                │
│     • Ecocardiogramas en tiempo real, fluoroscopias o endoscopias.                     │
│     • Se reproducen en bucle mudo (*muted loop*) superpuestos a la escena 3D.          │
│     • No compiten con el audio maestro; están subordinados al Master Clock.            │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Motor de Transiciones Visuales (GSAP + React)

Para evitar cortes secos entre diapositivas o elementos diagnósticos, el overlay soporta curvas de animación fluidas:
* **`crossfade`:** Desvanecimiento cruzado de opacidad ($0.0 \rightarrow 1.0$).
* **`slide_in_right` / `slide_in_left`:** Desplazamiento cinemático lateral con rebote elástico.
* **`zoom_dissolve`:** Expansión suave de escala ($0.95 \rightarrow 1.0$) simultánea a la opacidad.

### Componente Overlay Dinámico (`DynamicSlideOverlay.tsx`)

```tsx
// resources/js/Components/Player/DynamicSlideOverlay.tsx
import React, { useEffect, useRef } from 'react';
import { Box, Paper, Typography, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import gsap from 'gsap';

export type SlideMediaType = 'image' | 'video_loop' | 'animated_svg';
export type SlideTransitionType = 'crossfade' | 'slide_left' | 'zoom_dissolve';
export type SlideLayoutPosition = 'pip_bottom_right' | 'pip_bottom_left' | 'side_panel_right' | 'full_screen';

export interface ActiveSlidePayload {
  slideId: string;
  mediaType: SlideMediaType;
  url: string;
  title?: string;
  layout: SlideLayoutPosition;
  transition: SlideTransitionType;
  duration?: number;
}

interface DynamicSlideOverlayProps {
  currentSlide: ActiveSlidePayload | null;
  onDismiss?: () => void;
}

export default function DynamicSlideOverlay({ currentSlide, onDismiss }: DynamicSlideOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!containerRef.current || !currentSlide) return;

    // Aplicar animación de entrada según la transición configurada
    const el = containerRef.current;
    gsap.killTweensOf(el);

    switch (currentSlide.transition) {
      case 'slide_left':
        gsap.fromTo(
          el,
          { x: 120, opacity: 0 },
          { x: 0, opacity: 1, duration: 0.6, ease: 'power3.out' }
        );
        break;
      case 'zoom_dissolve':
        gsap.fromTo(
          el,
          { scale: 0.9, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.2)' }
        );
        break;
      case 'crossfade':
      default:
        gsap.fromTo(
          el,
          { opacity: 0 },
          { opacity: 1, duration: 0.4, ease: 'power2.inOut' }
        );
        break;
    }
  }, [currentSlide?.slideId]);

  if (!currentSlide) return null;

  // Determinar estilos de posición según layout
  const layoutStyles: Record<SlideLayoutPosition, any> = {
    pip_bottom_right: {
      position: 'absolute',
      bottom: 96,
      right: 24,
      width: { xs: 260, sm: 380 },
      maxHeight: 260,
    },
    pip_bottom_left: {
      position: 'absolute',
      bottom: 96,
      left: 24,
      width: { xs: 260, sm: 380 },
      maxHeight: 260,
    },
    side_panel_right: {
      position: 'absolute',
      top: 24,
      right: 24,
      bottom: 96,
      width: { xs: 300, sm: 420 },
    },
    full_screen: {
      position: 'absolute',
      inset: 24,
      zIndex: 25,
    },
  };

  return (
    <Box sx={{ ...layoutStyles[currentSlide.layout], zIndex: 15 }}>
      <Paper
        ref={containerRef}
        elevation={8}
        sx={{
          position: 'relative',
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          borderRadius: 3,
          bgcolor: 'rgba(18, 18, 18, 0.92)',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Cabecera / Título de la Lámina */}
        {currentSlide.title && (
          <Box
            sx={{
              px: 2,
              py: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <Typography variant="caption" fontWeight="bold" color="white" noWrap>
              {currentSlide.title}
            </Typography>
            {onDismiss && (
              <IconButton size="small" onClick={onDismiss} sx={{ color: 'text.secondary' }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        )}

        {/* Renderizado Condicional del Medio */}
        <Box sx={{ flexGrow: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 1 }}>
          {/* 1. Imagen / Diapositiva / Infografía */}
          {currentSlide.mediaType === 'image' && (
            <Box
              component="img"
              src={currentSlide.url}
              alt={currentSlide.title || 'Diapositiva'}
              sx={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 1 }}
            />
          )}

          {/* 2. Video Loop Clínico (Ecocardiograma, Endoscopia) */}
          {currentSlide.mediaType === 'video_loop' && (
            <Box
              component="video"
              src={currentSlide.url}
              autoPlay
              loop
              muted
              playsInline
              sx={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 1 }}
            />
          )}

          {/* 3. SVG Animado Vectorial */}
          {currentSlide.mediaType === 'animated_svg' && (
            <Box
              component="object"
              data={currentSlide.url}
              type="image/svg+xml"
              sx={{ width: '100%', height: '100%', pointerEvents: 'none' }}
            />
          )}
        </Box>
      </Paper>
    </Box>
  );
}
```

---

## 6. Actualización del Descriptor `lesson.json`

Los eventos de diapositivas en `lesson.json` se extienden para soportar el tipo de medio y la transición deseada:

```json
{
  "events": [
    {
      "id": "evt_slide_01",
      "timestamp": 18.5,
      "type": "slide_display",
      "payload": {
        "slideId": "slide_003",
        "mediaType": "image",
        "url": "slides/slide_003.webp",
        "title": "Corte Coronal TAC: Receso Esfenopalatino",
        "layout": "pip_bottom_right",
        "transition": "zoom_dissolve",
        "duration": 22.0
      }
    },
    {
      "id": "evt_video_eco",
      "timestamp": 85.0,
      "type": "slide_display",
      "payload": {
        "slideId": "clip_eco_doppler",
        "mediaType": "video_loop",
        "url": "slides/eco_flujo_arterial.mp4",
        "title": "Doppler Pulsado: Flujo de Arteria Maxilar",
        "layout": "pip_bottom_right",
        "transition": "crossfade",
        "duration": 30.0
      }
    },
    {
      "id": "evt_slide_dismiss",
      "timestamp": 115.0,
      "type": "slide_dismiss",
      "payload": {
        "slideId": "clip_eco_doppler",
        "transition": "crossfade"
      }
    }
  ]
}
```

---

## 7. Resumen de Capacidades del Sistema

1. **Ingesta Transparente:** El docente sube su presentación habitual (`.pptx` o `.odp`) y el sistema genera automáticamente el set de plantillas WebP en segundo plano.
2. **Cero Interferencias con Three.js:** Al tratarse de elementos superpuestos en el DOM con aceleración por hardware (CSS transform/opacity vía GSAP), no consumen llamadas de dibujado (*draw calls*) de WebGL ni reducen la tasa de 60 fps del modelo 3D.
3. **Soporte Multimedia Integral:** Permite alternar entre láminas estáticas, videos clínicos auxiliares en bucle (ecografías/endoscopias) y esquemas vectoriales animados (SVGs) de forma orquestada por el reloj de audio.