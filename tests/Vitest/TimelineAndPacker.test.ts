import { describe, it, expect } from 'vitest';
import {
    evaluateCameraAtTime,
    evaluateMeshStatesAtTime,
    evaluateActiveAnimationAtTime,
    evaluateActiveSlideAtTime,
} from '../../resources/js/Services/TimelineEvaluator';
import { IlpkgPacker } from '../../resources/js/Services/IlpkgPacker';
import { IlpkgLesson, TimelineEvent } from '../../resources/js/types/ilpkg-lesson';
import { IlpkgManifest } from '../../resources/js/types/ilpkg-manifest';

describe('TimelineEvaluator & IlpkgPacker', () => {
    it('interpola posición de cámara entre keyframes', () => {
        const events: TimelineEvent[] = [
            {
                id: 'cam_1',
                timestamp: 10,
                type: 'camera_transform',
                payload: { position: [10, 0, 0], target: [0, 0, 0], duration: 2, easing: 'linear' },
            },
        ];
        const mid = evaluateCameraAtTime(events, 11, { position: [0, 0, 0], target: [0, 0, 0] });
        expect(mid?.position[0]).toBeCloseTo(5, 3);
    });

    it('evalúa visibilidad, opacidad, animación GLTF y diapositivas con dismiss', () => {
        const events: TimelineEvent[] = [
            {
                id: 'm1',
                timestamp: 2,
                type: 'mesh_opacity',
                payload: { structures: [{ name: 'maxilla', opacity: 0.3 }] },
            },
            {
                id: 'a1',
                timestamp: 5,
                type: 'model_animation',
                payload: { clipName: 'dissection', duration: 4, loop: true, speed: 1 },
            },
            {
                id: 's1',
                timestamp: 3,
                type: 'slide_display',
                payload: { slideId: 'slide_01', duration: 10, layout: 'pip_bottom_right', transition: 'crossfade' },
            },
            {
                id: 's_end',
                timestamp: 8,
                type: 'slide_dismiss',
                payload: { slideId: 'slide_01' },
            },
        ];

        const lesson: IlpkgLesson = {
            version: '1.0.0',
            timeline: { duration: 30, events, checkpoints: [] },
        };

        const meshes = evaluateMeshStatesAtTime(events, ['maxilla'], 3);
        expect(meshes.maxilla.opacity).toBeCloseTo(0.3, 3);

        const anim = evaluateActiveAnimationAtTime(events, 7);
        expect(anim?.clipName).toBe('dissection');
        expect(anim?.localTime).toBeCloseTo(2, 3);

        expect(evaluateActiveSlideAtTime(lesson, 6)?.id).toBe('s1');
        expect(evaluateActiveSlideAtTime(lesson, 9)).toBeNull();
    });

    it('empaqueta y extrae audioClips y slideAssets en round-trip .ilpkg', async () => {
        const manifest: IlpkgManifest = {
            formatVersion: '1.0.0',
            packageId: 'pkg_roundtrip',
            metadata: {
                title: 'Roundtrip Test',
                slug: 'roundtrip-test',
                authors: [{ name: 'Tester' }],
                discipline: 'Anatomía',
                language: 'es-MX',
                license: 'CC-BY',
                createdAt: '2026-01-01T00:00:00Z',
                updatedAt: '2026-01-01T00:00:00Z',
            },
            pedagogy: {
                estimatedDurationSeconds: 10,
                passingScore: 80,
                totalCheckpoints: 0,
                maxAttemptsAllowed: 0,
                allowScrubbingAfterPass: true,
            },
            runtimeRequirements: { engineVersion: '1.0.0', webglVersion: 2, audioContext: true },
            assets: {
                entrypoint: 'lesson.json',
                thumbnail: 'thumb.webp',
                masterAudio: { path: 'audio/narration.wav', mimeType: 'audio/wav', duration: 10, sampleRate: 48000 },
                audioClips: [{ id: 'clip_1', title: 'Intro', path: 'audio/clips/clip_1.webm', startTime: 0, duration: 10, order: 0 }],
                models3D: [{ id: 'm1', path: 'models/anatomy.glb', format: 'gltf-binary', dracoCompressed: false, structures: ['maxilla'] }],
                staticSlides: [{ id: 'slide_1', path: 'slides/slide_1.webp', mimeType: 'image/webp', mediaType: 'image', title: 'Slide 1' }],
            },
        };

        const lesson: IlpkgLesson = {
            version: '1.0.0',
            timeline: { duration: 10, events: [], checkpoints: [] },
        };

        const dummyAudio = new Blob(['RIFF'], { type: 'audio/wav' });
        const dummyModel = new Blob(['glTF'], { type: 'model/gltf-binary' });
        const dummySlide = new Blob(['WEBP'], { type: 'image/webp' });
        const dummyClip = new Blob(['WEBM'], { type: 'audio/webm' });

        // Polyfill URL.createObjectURL / revokeObjectURL for jsdom if missing
        if (!URL.createObjectURL) {
            URL.createObjectURL = () => 'blob:mock';
            URL.revokeObjectURL = () => {};
        }

        const { blob } = await IlpkgPacker.buildPackageBlob({
            manifest,
            lesson,
            audioBlob: dummyAudio,
            modelBlob: dummyModel,
            audioClips: [{ id: 'clip_1', title: 'Intro', blob: dummyClip, url: 'blob:clip', duration: 10 }],
            slideAssets: {
                slide_1: {
                    id: 'slide_1',
                    title: 'Slide 1',
                    path: 'slides/slide_1.webp',
                    mimeType: 'image/webp',
                    mediaType: 'image',
                    blob: dummySlide,
                    url: 'blob:slide',
                },
            },
        });

        const extracted = await IlpkgPacker.extractPackage(blob);
        expect(extracted.manifest.packageId).toBe('pkg_roundtrip');
        expect(extracted.audioClips).toHaveLength(1);
        expect(extracted.slideAssets.slide_1.title).toBe('Slide 1');
    });
});
