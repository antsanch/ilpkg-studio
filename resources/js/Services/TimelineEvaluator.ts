import { EasingType, IlpkgLesson, TimelineEvent } from '../types/ilpkg-lesson';
import { MeshVisualState, CameraPose } from '../Stores/useStudioStore';

function applyEasing(t: number, easing?: EasingType): number {
    const x = Math.max(0, Math.min(1, t));
    switch (easing) {
        case 'power2.inOut':
            return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
        case 'power3.out':
            return 1 - Math.pow(1 - x, 3);
        case 'sine.inOut':
            return -(Math.cos(Math.PI * x) - 1) / 2;
        case 'linear':
        default:
            return x;
    }
}

function lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
}

function lerpVec3(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * Calcula la pose de cámara interpolada para un instante `time` dado.
 */
export function evaluateCameraAtTime(
    events: TimelineEvent[],
    time: number,
    defaultPose: CameraPose = { position: [0, 1.2, 4.5], target: [0, 0, 0] }
): CameraPose | null {
    const camEvents = events
        .filter((e) => e.type === 'camera_transform')
        .sort((a, b) => a.timestamp - b.timestamp);

    if (camEvents.length === 0) return null;

    let prevPose: CameraPose = defaultPose;
    for (const evt of camEvents) {
        const start = evt.timestamp;
        const dur = Math.max(0.05, Number(evt.payload?.duration || 0.8));
        const end = start + dur;
        const targetPose: CameraPose = {
            position: evt.payload?.position || defaultPose.position,
            target: evt.payload?.target || defaultPose.target,
        };

        if (time < start) {
            return prevPose;
        }
        if (time >= start && time <= end) {
            const rawT = (time - start) / dur;
            const easedT = applyEasing(rawT, evt.payload?.easing);
            return {
                position: lerpVec3(prevPose.position, targetPose.position, easedT),
                target: lerpVec3(prevPose.target, targetPose.target, easedT),
            };
        }
        prevPose = targetPose;
    }

    return prevPose;
}

/**
 * Evalúa visibilidad, opacidad y resaltado acumulado de mallas hasta `time`.
 */
export function evaluateMeshStatesAtTime(
    events: TimelineEvent[],
    structures: string[],
    time: number
): Record<string, MeshVisualState> {
    const result: Record<string, MeshVisualState> = {};
    structures.forEach((name) => {
        result[name] = { visible: true, opacity: 1.0 };
    });

    const sorted = events
        .filter((e) => ['mesh_opacity', 'mesh_visibility', 'mesh_highlight'].includes(e.type) && e.timestamp <= time)
        .sort((a, b) => a.timestamp - b.timestamp);

    for (const evt of sorted) {
        if (evt.type === 'mesh_opacity' && Array.isArray(evt.payload?.structures)) {
            for (const item of evt.payload.structures) {
                const prev = result[item.name] || { visible: true, opacity: 1.0 };
                result[item.name] = { ...prev, opacity: Number(item.opacity ?? 1.0) };
            }
        } else if (evt.type === 'mesh_visibility' && Array.isArray(evt.payload?.structures)) {
            for (const item of evt.payload.structures) {
                const prev = result[item.name] || { visible: true, opacity: 1.0 };
                result[item.name] = { ...prev, visible: Boolean(item.visible) };
            }
        } else if (evt.type === 'mesh_highlight' && Array.isArray(evt.payload?.structures)) {
            const dur = Number(evt.payload?.duration || 4.0);
            const isActive = time <= evt.timestamp + dur;
            for (const name of evt.payload.structures) {
                const prev = result[name] || { visible: true, opacity: 1.0 };
                result[name] = {
                    ...prev,
                    highlightColor: isActive ? evt.payload?.emissiveColor || '#0288d1' : undefined,
                };
            }
        }
    }

    return result;
}

/**
 * Determina la animación GLTF activa en `time`.
 */
export function evaluateActiveAnimationAtTime(
    events: TimelineEvent[],
    time: number
): { clipName: string; localTime: number; loop: boolean; speed: number } | null {
    const animEvents = events
        .filter((e) => e.type === 'model_animation')
        .sort((a, b) => a.timestamp - b.timestamp);

    for (let i = animEvents.length - 1; i >= 0; i--) {
        const evt = animEvents[i];
        const dur = Number(evt.payload?.duration || 5.0);
        if (time >= evt.timestamp && time <= evt.timestamp + dur) {
            return {
                clipName: evt.payload?.clipName,
                localTime: (time - evt.timestamp) * Number(evt.payload?.speed || 1.0),
                loop: Boolean(evt.payload?.loop),
                speed: Number(evt.payload?.speed || 1.0),
            };
        }
    }
    return null;
}

/**
 * Determina la diapositiva / video loop activo en `time` respetando `slide_dismiss`.
 */
export function evaluateActiveSlideAtTime(lesson: IlpkgLesson | null, time: number): TimelineEvent | null {
    if (!lesson) return null;
    const events = lesson.timeline.events
        .filter((e) => (e.type === 'slide_display' || e.type === 'slide_dismiss') && e.timestamp <= time)
        .sort((a, b) => a.timestamp - b.timestamp);

    let active: TimelineEvent | null = null;
    for (const evt of events) {
        if (evt.type === 'slide_display') {
            const dur = Number(evt.payload?.duration || 10.0);
            if (time <= evt.timestamp + dur) {
                active = evt;
            } else {
                active = null;
            }
        } else if (evt.type === 'slide_dismiss') {
            if (!active || !evt.payload?.slideId || evt.payload.slideId === active.payload?.slideId) {
                active = null;
            }
        }
    }
    return active;
}
