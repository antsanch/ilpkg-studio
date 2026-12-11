# Arquitectura de Audio Multi-Clip: Grabación Segmentada, Edición No Destructiva y Concatenación
**Módulo:** ILPKG Studio / Motor de Audio  
**Ecosistema:** Libro Aumentado de Anatomía Biomédica (LAAB)  
**Tecnologías:** Web Audio API (`OfflineAudioContext`, `AudioBuffer`), `MediaRecorder`, TypeScript, React 18+

---

## 1. El Dilema Técnico: ¿Audio Monolítico vs. Playlist vs. Híbrido?

Cuando un docente graba una lección de 5 a 10 minutos, obligarlo a grabar una sola toma monolítica genera fricción: **un error de dicción en el minuto 4 lo obligaría a descartar todo o a utilizar herramientas externas de edición**.

Existen tres arquitecturas posibles para resolver esto:

| Criterio | Opción A: Solo Clip Monolítico | Opción B: Playlist de Clips en Tiempo Real (Player) | Opción C (Recomendada): Enfoque Híbrido DAW |
| :--- | :--- | :--- | :--- |
| **Experiencia del Autor** | Rígida. Un fallo arruina la grabación completa. | Flexible. Graba fragmento por fragmento. | **Óptima.** Graba tomas independientes, regraba partes específicas y reordena. |
| **Precisión del Master Clock (3D)** | Milimétrica. Un solo `audio.currentTime`. | **Inestable.** Latencias de carga entre clips producen micro-saltos (*gap jitter*) que desfasan Three.js. | **Milimétrica.** El reproductor consume un audio continuo unificado sin pausas. |
| **Persistencia y Re-edición** | Difícil de corregir meses después. | Preserva los fragmentos individuales. | **Preserva clips originales en el `.ilpkg` y genera el master continuo automáticamente.** |

### La Solución Ideal: Arquitectura Híbrida DAW (Digital Audio Workstation)
1. **En Fase de Creación (Studio):** El autor trabaja con **bloques o tomas independientes** (`clips`). Puede regrabar únicamente la explicación del *nervio maxilar* sin tocar la introducción ni la conclusión.
2. **En Fase de Empaquetado (`.ilpkg`):** El navegador utiliza la **Web Audio API (`OfflineAudioContext`)** para unir (*stitch*) instantáneamente todos los fragmentos en una sola pista continua sin pausas (*gapless master track*).
3. **Persistencia Dual en el Paquete:** El archivo `.ilpkg` almacena tanto el archivo compilado `audio/narration.webm` (para el alumno) como la carpeta interna `audio/clips/` con sus metadatos (para que el docente pueda volver a editarlo a futuro).

---

## 2. Flujo Operativo de la Línea de Tiempo Multi-Clip

```text
[ Micrófono Docente ]
         │
         ├────────────► Grabar Toma 1 (Intro)        ──► [ Clip 1: 00:00 - 00:45 ]
         ├────────────► Grabar Toma 2 (Hueso Palatino) ──► [ Clip 2: 00:45 - 02:10 ]
         └────────────► Grabar Toma 3 (Nervio V2)    ──► [ Clip 3: 02:10 - 03:30 ]
                                                                   │
                                                                   ▼
                                                 [ ¿Se equivocó en Toma 2? ]
                                                                   │
                                           Re-grabar solo Toma 2 (Reemplazo local)
                                                                   │
                                                                   ▼
                                                 [ "Compilar Master .ilpkg" ]
                                                                   │
                           ┌───────────────────────────────────────┴───────────────────────────────────────┐
                           ▼                                                                               ▼
              [ OfflineAudioContext (Web Audio API) ]                                          [ ILPKG Manifest Packer ]
              • Decodificación a AudioBuffers                                                 • Inyecta `audio/clips/*.webm`
              • Concatenación gapless con padding a 48 kHz                                    • Inyecta `audio/narration.webm`
              • Renderizado a Blob único continuo                                             • Preserva marcas de tiempo de cortes
```

---

## 3. Modelo de Datos de Clips en `manifest.json` y `lesson.json`

Para mantener la compatibilidad y permitir la edición modular, extendemos la sección de audio en los descriptores:

```json
{
  "assets": {
    "masterAudio": {
      "path": "audio/narration.webm",
      "mimeType": "audio/webm; codecs=opus",
      "duration": 210.5
    },
    "audioClips": [
      {
        "id": "clip_001",
        "title": "Introducción y límites óseos",
        "path": "audio/clips/clip_001.webm",
        "startTime": 0.0,
        "duration": 45.2,
        "order": 0
      },
      {
        "id": "clip_002",
        "title": "Foramen esfenopalatino y vasos",
        "path": "audio/clips/clip_002.webm",
        "startTime": 45.2,
        "duration": 85.0,
        "order": 1
      },
      {
        "id": "clip_003",
        "title": "Ramas terminales del nervio maxilar",
        "path": "audio/clips/clip_003.webm",
        "startTime": 130.2,
        "duration": 80.3,
        "order": 2
      }
    ]
  }
}
```

---

## 4. Motor de Concatenación en el Navegador (`AudioStitcher.ts`)

Este servicio toma múltiples `Blob` de audio grabados en el navegador, los decodifica en búferes PCM flotantes mediante `AudioContext`, los ensambla de forma consecutiva en un `OfflineAudioContext` y genera el master continuo gapless sin depender de llamadas al backend de Laravel:

```typescript
// resources/js/Services/AudioStitcher.ts

export interface AudioClipItem {
  id: string;
  title: string;
  blob: Blob;
  duration: number; // Duración en segundos
}

export class AudioStitcher {
  /**
   * Concatena un arreglo ordenado de Blobs de audio en un único AudioBuffer continuo
   */
  public static async concatenateClips(
    clips: AudioClipItem[],
    sampleRate: number = 48000
  ): Promise<AudioBuffer> {
    if (clips.length === 0) {
      throw new Error('No hay clips de audio para concatenar.');
    }

    const tempCtx = new (window.AudioContext || (window as any).webkitAudioContext)({
      sampleRate,
    });

    // 1. Decodificar todos los Blobs a AudioBuffers en paralelo
    const decodedBuffers: AudioBuffer[] = await Promise.all(
      clips.map(async (clip) => {
        const arrayBuffer = await clip.blob.arrayBuffer();
        return await tempCtx.decodeAudioData(arrayBuffer);
      })
    );

    // 2. Calcular la duración total combinada
    const totalLength = decodedBuffers.reduce((acc, buf) => acc + buf.length, 0);
    const numberOfChannels = 1; // Mono optimizado para locución anatómica

    // 3. Crear el contexto de renderizado offline
    const offlineCtx = new OfflineAudioContext(numberOfChannels, totalLength, sampleRate);

    // 4. Posicionar cada buffer consecutivamente en la línea de tiempo
    let currentSampleOffset = 0;
    for (const buffer of decodedBuffers) {
      const source = offlineCtx.createBufferSource();
      source.buffer = buffer;
      source.connect(offlineCtx.destination);
      source.start(currentSampleOffset / sampleRate);
      currentSampleOffset += buffer.length;
    }

    // 5. Renderizar a velocidad de hardware (procesamiento casi instantáneo)
    const masterBuffer = await offlineCtx.startRendering();
    await tempCtx.close();

    return masterBuffer;
  }

  /**
   * Convierte un AudioBuffer de Web Audio API a un Blob codificado en WAV/PCM estándar
   * listo para reproducirse o empaquetarse en el .ilpkg
   */
  public static bufferToWavBlob(buffer: AudioBuffer): Blob {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const format = 1; // PCM lineal
    const bitDepth = 16;

    const channelData = buffer.getChannelData(0);
    const dataLength = channelData.length * (bitDepth / 8);
    const bufferSize = 44 + dataLength;
    const arrayBuffer = new ArrayBuffer(bufferSize);
    const view = new DataView(arrayBuffer);

    // Encabezado RIFF
    this.writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataLength, true);
    this.writeString(view, 8, 'WAVE');

    // Subchunk 'fmt '
    this.writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * numChannels * (bitDepth / 8), true);
    view.setUint16(32, numChannels * (bitDepth / 8), true);
    view.setUint16(34, bitDepth, true);

    // Subchunk 'data'
    this.writeString(view, 36, 'data');
    view.setUint32(40, dataLength, true);

    // Escribir muestras de audio normalizadas a Int16
    let offset = 44;
    for (let i = 0; i < channelData.length; i++) {
      const sample = Math.max(-1, Math.min(1, channelData[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
      offset += 2;
    }

    return new Blob([view], { type: 'audio/wav' });
  }

  private static writeString(view: DataView, offset: number, string: string): void {
    for (let i = 0; i < string.length; i++) {
      view.setUint8(offset + i, string.charCodeAt(i));
    }
  }
}
```

---

## 5. Hook de Gestión Multi-Toma (`useMultiClipManager.ts`)

Permite a la interfaz del Studio listar, reordenar, preescuchar y regrabar fragmentos de forma aislada:

```typescript
// resources/js/Hooks/useMultiClipManager.ts
import { useState, useCallback } from 'react';
import { AudioClipItem, AudioStitcher } from '@/Services/AudioStitcher';

export function useMultiClipManager() {
  const [clips, setClips] = useState<AudioClipItem[]>([]);
  const [isStitching, setIsStitching] = useState(false);
  const [masterAudioUrl, setMasterAudioUrl] = useState<string | null>(null);
  const [masterBlob, setMasterBlob] = useState<Blob | null>(null);

  // Agregar nuevo fragmento grabado
  const addClip = useCallback((title: string, blob: Blob, duration: number) => {
    const newClip: AudioClipItem = {
      id: `clip_${Date.now()}`,
      title: title || `Toma #${clips.length + 1}`,
      blob,
      duration,
    };
    setClips((prev) => [...prev, newClip]);
  }, [clips.length]);

  // Reemplazar un fragmento específico (regrabación puntual)
  const replaceClip = useCallback((clipId: string, newBlob: Blob, newDuration: number) => {
    setClips((prev) =>
      prev.map((clip) =>
        clip.id === clipId ? { ...clip, blob: newBlob, duration: newDuration } : clip
      )
    );
  }, []);

  // Eliminar un fragmento
  const removeClip = useCallback((clipId: string) => {
    setClips((prev) => prev.filter((c) => c.id !== clipId));
  }, []);

  // Reordenar clips (por ejemplo con drag and drop)
  const reorderClips = useCallback((startIndex: number, endIndex: number) => {
    setClips((prev) => {
      const result = Array.from(prev);
      const [removed] = result.splice(startIndex, 1);
      result.splice(endIndex, 0, removed);
      return result;
    });
  }, []);

  // Ensamblar el master gapless
  const compileMasterAudio = useCallback(async (): Promise<{ blob: Blob; url: string }> => {
    if (clips.length === 0) {
      throw new Error('No hay clips para compilar.');
    }

    setIsStitching(true);
    try {
      const masterBuffer = await AudioStitcher.concatenateClips(clips);
      const compiledBlob = AudioStitcher.bufferToWavBlob(masterBuffer);
      const compiledUrl = URL.createObjectURL(compiledBlob);

      setMasterBlob(compiledBlob);
      setMasterAudioUrl(compiledUrl);
      setIsStitching(false);

      return { blob: compiledBlob, url: compiledUrl };
    } catch (err) {
      setIsStitching(false);
      throw err;
    }
  }, [clips]);

  const totalDuration = clips.reduce((acc, c) => acc + c.duration, 0);

  return {
    clips,
    totalDuration,
    isStitching,
    masterBlob,
    masterAudioUrl,
    addClip,
    replaceClip,
    removeClip,
    reorderClips,
    compileMasterAudio,
  };
}
```

---

## 6. Panel de Gestión de Tomas en el Studio (`AudioClipsDrawer.tsx`)

Componente de interfaz en Material UI integrado en el ILPKG Studio que permite al anatomista gestionar las tomas de su lección:

```tsx
// resources/js/Components/Studio/AudioClipsDrawer.tsx
import React, { useState } from 'react';
import {
  Box,
  Typography,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Button,
  Paper,
  Chip,
  Divider,
  Stack,
  CircularProgress,
} from '@mui/material';
import PlayCircleOutlineIcon from '@mui/icons-material/PlayCircleOutline';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import MicIcon from '@mui/icons-material/Mic';
import LibraryMusicIcon from '@mui/icons-material/LibraryMusic';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import AudioRecorderModal from './AudioRecorderModal';
import { useMultiClipManager } from '@/Hooks/useMultiClipManager';

export default function AudioClipsDrawer({
  onMasterCompiled,
}: {
  onMasterCompiled: (masterBlob: Blob, masterUrl: string, clips: any[]) => void;
}) {
  const {
    clips,
    totalDuration,
    isStitching,
    addClip,
    replaceClip,
    removeClip,
    compileMasterAudio,
  } = useMultiClipManager();

  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [targetReplaceClipId, setTargetReplaceClipId] = useState<string | null>(null);

  const formatSecs = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleAudioConfirmed = (blob: Blob, url: string, duration: number) => {
    if (targetReplaceClipId) {
      replaceClip(targetReplaceClipId, blob, duration);
      setTargetReplaceClipId(null);
    } else {
      addClip(`Sección #${clips.length + 1}`, blob, duration);
    }
  };

  const handleCompile = async () => {
    const { blob, url } = await compileMasterAudio();
    onMasterCompiled(blob, url, clips);
  };

  return (
    <Paper sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column' }} elevation={2}>
      <Stack direction="row" alignItems="center" spacing={1} mb={2}>
        <LibraryMusicIcon color="primary" />
        <Typography variant="h6" fontWeight="bold">
          Tomas de Locución
        </Typography>
        <Chip label={`${clips.length} tomas`} size="small" color="primary" variant="outlined" />
      </Stack>

      <Typography variant="caption" color="text.secondary" gutterBottom>
        Graba tu lección por fragmentos anatómicos. Puedes repetir cualquier sección sin alterar las demás.
      </Typography>

      <Divider sx={{ my: 1.5 }} />

      {/* Lista de Clips */}
      <List sx={{ flexGrow: 1, overflowY: 'auto' }}>
        {clips.length === 0 ? (
          <Box sx={{ textAlign: 'center', py: 4, color: 'text.secondary' }}>
            <Typography variant="body2">No hay fragmentos grabados aún.</Typography>
          </Box>
        ) : (
          clips.map((clip, index) => (
            <ListItem
              key={clip.id}
              sx={{
                mb: 1,
                bgcolor: 'action.hover',
                borderRadius: 2,
                border: '1px solid rgba(0,0,0,0.06)',
              }}
            >
              <ListItemText
                primary={`${index + 1}. ${clip.title}`}
                secondary={`Duración: ${formatSecs(clip.duration)}`}
              />
              <ListItemSecondaryAction>
                <IconButton
                  size="small"
                  onClick={() => {
                    const audio = new Audio(URL.createObjectURL(clip.blob));
                    audio.play();
                  }}
                >
                  <PlayCircleOutlineIcon />
                </IconButton>
                <IconButton
                  size="small"
                  color="warning"
                  onClick={() => {
                    setTargetReplaceClipId(clip.id);
                    setIsRecordModalOpen(true);
                  }}
                  title="Regrabar esta toma"
                >
                  <MicIcon fontSize="small" />
                </IconButton>
                <IconButton size="small" color="error" onClick={() => removeClip(clip.id)}>
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              </ListItemSecondaryAction>
            </ListItem>
          ))
        )}
      </List>

      <Divider sx={{ my: 1.5 }} />

      {/* Footer y Acciones */}
      <Stack spacing={1.5}>
        <Typography variant="body2" fontWeight="bold" textAlign="right">
          Duración Total Estimada: {formatSecs(totalDuration)}
        </Typography>

        <Button
          variant="outlined"
          color="primary"
          startIcon={<MicIcon />}
          fullWidth
          onClick={() => {
            setTargetReplaceClipId(null);
            setIsRecordModalOpen(true);
          }}
        >
          Grabar Nueva Toma
        </Button>

        <Button
          variant="contained"
          color="success"
          startIcon={isStitching ? <CircularProgress size={18} color="inherit" /> : <CheckCircleIcon />}
          disabled={clips.length === 0 || isStitching}
          fullWidth
          onClick={handleCompile}
        >
          {isStitching ? 'Concatenando...' : 'Ensamblar Pista Maestra'}
        </Button>
      </Stack>

      <AudioRecorderModal
        open={isRecordModalOpen}
        onClose={() => setIsRecordModalOpen(false)}
        onAudioConfirmed={handleAudioConfirmed}
      />
    </Paper>
  );
}
```

---

## 7. Ventajas de esta Arquitectura para LAAB

1. **Grabación Incremental sin Fatiga:** El anatomista puede estructurar su guion por puntos anatómicos (1. Hueso, 2. Arteria, 3. Nervio) y grabar de forma fraccionada.
2. **Reemplazo Quirúrgico de Errores:** Si el docente pronunció mal un término en la toma 2, simplemente pulsa el botón de micrófono en esa toma, la regraba en 30 segundos y el resto de la lección permanece intacta.
3. **Cero Desfase en Three.js:** Al momento de compilar el `.ilpkg`, los clips se aplanan en una sola onda continua en memoria con Web Audio API (`AudioStitcher`), garantizando que el reloj del alumno sea unívoco y estricto a 60 fps.
4. **Resguardo de Fragmentos:** Al guardar los clips individuales en la carpeta `audio/clips/` del ZIP, la autoría futura nunca se pierde: el archivo `.ilpkg` funciona como un archivo de proyecto de edición completamente reabrible.