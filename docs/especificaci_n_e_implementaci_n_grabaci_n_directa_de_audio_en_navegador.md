# Módulo de Grabación Directa de Audio en Navegador (In-Browser Master Voice Recording)
**Módulo:** ILPKG Studio / Autoría de Narración  
**Ecosistema:** Libro Aumentado de Anatomía Biomédica (LAAB)  
**Tecnologías:** `MediaStream Recording API` (`MediaRecorder`), `Web Audio API` (`AudioContext`, `AnalyserNode`), React 18+, TypeScript, Material UI

---

## 1. Viabilidad y Arquitectura del Flujo

Es completamente viable y altamente conveniente. Permitir la grabación directa en el navegador elimina la fricción de requerir software externo de locución (como Audacity) para los docentes y anatomistas.

### Flujo Operativo en el Studio

```text
[ Micrófono Docente ]
         │
         ▼
[ navigator.mediaDevices.getUserMedia({ audio: true }) ]
         │
         ├───────────────────────────────┬───────────────────────────────┐
         ▼                               ▼                               ▼
 [ AnalyserNode (Web Audio API) ]  [ MediaRecorder ]            [ Master Clock Clockwork ]
  • Medición de decibelios (VU)     • Muestreo 48 kHz Opus       • Temporizador milimétrico
  • Visualización de onda en vivo   • Segmentación en Chunks     • Sincronización con R3F
         │                               │
         ▼                               ▼
 [ Canvas / VU Meter en UI ]       [ Blob: audio/webm;codecs=opus ]
                                         │
                                         ▼
                            [ useStudioStore / ILPKG Packer ]
                            • Inyección directa a la línea de tiempo
                            • Guardado local en IndexedDB o envío a S3/Laravel
```

---

## 2. Requisitos Técnicos y Parámetros de Grabación

1. **Formato y Códec:** `audio/webm;codecs=opus` a 48,000 Hz (códec estándar de ultra alta compresión y fidelidad para voz, soportado por todos los navegadores modernos, incluyendo Safari 14.1+ y Chrome/Firefox/Edge).
2. **Cancelación de Ruido y Ganancia Automática:** Configuración de constraints de audio en la petición de micrófono:
   ```typescript
   {
     audio: {
       echoCancellation: true,
       noiseSuppression: true,
       autoGainControl: true,
       channelCount: 1, // Mono optimizado para voz
       sampleRate: 48000
     }
   }
   ```
3. **Telemetría y VU Meter:** Implementación de un `AnalyserNode` para alertar al usuario si el audio está "mudo" (micrófono incorrecto) o "clipeando" (saturación en rojo).

---

## 3. Hook Reutilizable de Grabación (`useAudioRecorder.ts`)

```typescript
// resources/js/Hooks/useAudioRecorder.ts
import { useState, useRef, useCallback, useEffect } from 'react';

export type RecordingStatus = 'idle' | 'recording' | 'paused' | 'stopped';

export interface AudioRecorderHook {
  status: RecordingStatus;
  elapsedTime: number; // Segundos grabados
  audioBlob: Blob | null;
  audioUrl: string | null;
  volumeLevel: number; // 0.0 a 1.0 para VU Meter
  startRecording: () => Promise<void>;
  pauseRecording: () => void;
  resumeRecording: () => void;
  stopRecording: () => void;
  resetRecording: () => void;
  error: string | null;
}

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

  // Monitorización de volumen en tiempo real
  const updateVolume = useCallback(() => {
    if (!analyserRef.current) return;
    const buffer = new Uint8Array(analyserRef.current.fftSize);
    analyserRef.current.getByteTimeDomainData(buffer);

    // Calcular valor RMS (Root Mean Square)
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) {
      const x = (buffer[i] - 128) / 128;
      sum += x * x;
    }
    const rms = Math.sqrt(sum / buffer.length);
    setVolumeLevel(Math.min(rms * 4, 1.0)); // Normalizar a escala 0-1

    animFrameRef.current = requestAnimationFrame(updateVolume);
  }, []);

  const startRecording = async () => {
    setError(null);
    chunksRef.current = [];
    setElapsedTime(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 48000,
        },
      });
      streamRef.current = stream;

      // Configurar Analyser con Web Audio API
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      // Iniciar bucle de telemetría de volumen
      updateVolume();

      // Configurar MediaRecorder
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

      recorder.start(250); // Emitir chunks cada 250ms
      setStatus('recording');

      // Cronómetro de precisión
      const startTime = Date.now();
      timerIntervalRef.current = window.setInterval(() => {
        setElapsedTime((Date.now() - startTime) / 1000);
      }, 100);

    } catch (err: any) {
      setError(err.message || 'No se pudo acceder al micrófono');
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
      const baseTime = Date.now() - (elapsedTime * 1000);
      timerIntervalRef.current = window.setInterval(() => {
        setElapsedTime((Date.now() - baseTime) / 1000);
      }, 100);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && (status === 'recording' || status === 'paused')) {
      mediaRecorderRef.current.stop();
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    }
  };

  const resetRecording = () => {
    stopRecording();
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
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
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
```

---

## 4. Componente de Interfaz de Grabación (`AudioRecorderModal.tsx`)

Este modal se integra dentro del ILPKG Studio para permitir al docente grabar, previsualizar la forma de onda y asignar el audio grabado como el `masterAudio` del paquete:

```tsx
// resources/js/Components/Studio/AudioRecorderModal.tsx
import React, { useRef } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Box,
  Typography,
  Button,
  IconButton,
  LinearProgress,
  Stack,
  Alert,
  Tooltip,
} from '@mui/material';
import MicIcon from '@mui/icons-material/Mic';
import StopIcon from '@mui/icons-material/Stop';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import ReplayIcon from '@mui/icons-material/Replay';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useAudioRecorder } from '@/Hooks/useAudioRecorder';

interface AudioRecorderModalProps {
  open: boolean;
  onClose: () => void;
  onAudioConfirmed: (audioBlob: Blob, audioUrl: string, durationSeconds: number) => void;
}

export default function AudioRecorderModal({
  open,
  onClose,
  onAudioConfirmed,
}: AudioRecorderModalProps) {
  const {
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
  } = useAudioRecorder();

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${ms}`;
  };

  const handleConfirm = () => {
    if (audioBlob && audioUrl) {
      onAudioConfirmed(audioBlob, audioUrl, elapsedTime);
      onClose();
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3, p: 1 } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <MicIcon color="primary" />
        <Typography variant="h6" fontWeight="bold">
          Grabar Narración de la Lección
        </Typography>
      </DialogTitle>

      <DialogContent dividers>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Box sx={{ textAlign: 'center', py: 3 }}>
          {/* Cronómetro en tiempo real */}
          <Typography
            variant="h2"
            sx={{
              fontFamily: 'monospace',
              fontWeight: 'bold',
              color: status === 'recording' ? 'error.main' : 'text.primary',
              letterSpacing: 2,
            }}
          >
            {formatTimer(elapsedTime)}
          </Typography>

          {/* VU Meter (Monitor de Entrada de Micrófono) */}
          <Box sx={{ width: '80%', mx: 'auto', mt: 2, mb: 1 }}>
            <Typography variant="caption" color="text.secondary">
              Nivel de Micrófono
            </Typography>
            <LinearProgress
              variant="determinate"
              value={volumeLevel * 100}
              color={volumeLevel > 0.85 ? 'error' : volumeLevel > 0.5 ? 'warning' : 'success'}
              sx={{ height: 10, borderRadius: 5, bgcolor: 'action.hover' }}
            />
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {status === 'recording' && '● Grabando audio maestro en 48 kHz Opus...'}
            {status === 'paused' && '⏸ Grabación en pausa'}
            {status === 'stopped' && '✓ Grabación finalizada. Puedes escucharla antes de asignarla.'}
            {status === 'idle' && 'Presiona el botón rojo para iniciar la locución.'}
          </Typography>

          {/* Controles de Grabación */}
          <Stack direction="row" spacing={2} justifyContent="center" alignItems="center" sx={{ mt: 4 }}>
            {status === 'idle' && (
              <Button
                variant="contained"
                color="error"
                size="large"
                startIcon={<MicIcon />}
                onClick={startRecording}
                sx={{ borderRadius: 8, px: 4, py: 1.5 }}
              >
                Comenzar a Grabar
              </Button>
            )}

            {status === 'recording' && (
              <>
                <IconButton color="warning" onClick={pauseRecording} size="large">
                  <PauseIcon fontSize="large" />
                </IconButton>
                <Button
                  variant="contained"
                  color="error"
                  size="large"
                  startIcon={<StopIcon />}
                  onClick={stopRecording}
                  sx={{ borderRadius: 8, px: 3 }}
                >
                  Detener
                </Button>
              </>
            )}

            {status === 'paused' && (
              <>
                <IconButton color="success" onClick={resumeRecording} size="large">
                  <PlayArrowIcon fontSize="large" />
                </IconButton>
                <Button
                  variant="contained"
                  color="error"
                  size="large"
                  startIcon={<StopIcon />}
                  onClick={stopRecording}
                  sx={{ borderRadius: 8, px: 3 }}
                >
                  Detener
                </Button>
              </>
            )}

            {status === 'stopped' && (
              <Tooltip title="Descartar y volver a grabar">
                <Button variant="outlined" color="inherit" startIcon={<ReplayIcon />} onClick={resetRecording}>
                  Grabar de Nuevo
                </Button>
              </Tooltip>
            )}
          </Stack>

          {/* Reproductor de Preescucha */}
          {status === 'stopped' && audioUrl && (
            <Box sx={{ mt: 4, p: 2, bgcolor: 'background.default', borderRadius: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                Preescucha del Audio
              </Typography>
              <audio ref={previewAudioRef} src={audioUrl} controls style={{ width: '100%' }} />
            </Box>
          )}
        </Box>
      </DialogContent>

      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose} color="inherit">
          Cancelar
        </Button>
        <Button
          variant="contained"
          color="primary"
          startIcon={<CheckCircleIcon />}
          disabled={status !== 'stopped' || !audioBlob}
          onClick={handleConfirm}
        >
          Asignar al Studio
        </Button>
      </DialogActions>
    </Dialog>
  );
}
```

---

## 5. Integración con el Compilador del Paquete `.ilpkg`

Cuando el autor hace clic en **"Asignar al Studio"**, el callback `onAudioConfirmed` realiza dos tareas en una sola operación:

1. **Inyección en el Estado Global (`useStudioStore`):**
   ```typescript
   const handleAudioConfirmed = (audioBlob: Blob, audioUrl: string, durationSeconds: number) => {
     useStudioStore.setState({
       audioBlobUrl: audioUrl,
       duration: durationSeconds,
       masterAudioFile: new File([audioBlob], 'narration.webm', { type: 'audio/webm;codecs=opus' })
     });
   };
   ```
2. **Generación del Master Audio en el ZIP:**
   Al presionar *"Compilar .ilpkg"*, el `IlpkgPacker` toma directamente el `masterAudioFile` generado en memoria por el navegador y lo empaqueta dentro del contenedor bajo `audio/narration.webm`, sin haber requerido guardar archivos intermedios en el disco local del usuario.