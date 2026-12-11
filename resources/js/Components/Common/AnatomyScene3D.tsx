import React, { useEffect, useState, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshVisualState } from '../../Stores/useStudioStore';

export const PROCEDURAL_MESHES = [
    { name: 'maxilla', pos: [0.0, 0.0, 0.0] as [number, number, number], size: [0.9, 0.6, 0.7] as [number, number, number], defaultColor: '#cbd5e1' },
    { name: 'os_sphenoidale', pos: [0.0, 0.7, -0.6] as [number, number, number], size: [1.2, 0.5, 0.8] as [number, number, number], defaultColor: '#e2e8f0' },
    { name: 'os_palatinum', pos: [0.0, -0.4, -0.3] as [number, number, number], size: [0.6, 0.3, 0.5] as [number, number, number], defaultColor: '#94a3b8' },
    { name: 'arteria_maxillaris', pos: [0.35, 0.1, 0.1] as [number, number, number], size: [0.15, 0.8, 0.15] as [number, number, number], defaultColor: '#ef4444' },
    { name: 'nervus_maxillaris', pos: [-0.35, 0.25, -0.1] as [number, number, number], size: [0.12, 0.7, 0.12] as [number, number, number], defaultColor: '#eab308' },
];

export const PROCEDURAL_NAMES = PROCEDURAL_MESHES.map((m) => m.name);

interface AnatomyScene3DProps {
    modelBlobUrl: string | null;
    meshStates: Record<string, MeshVisualState>;
    selectedMeshNames?: string[];
    showWireframe?: boolean;
    showProceduralFallback?: boolean;
    activeAnimation?: { clipName: string; localTime: number; loop: boolean } | null;
    onStructuresDetected?: (names: string[], animations: string[]) => void;
    onMeshClick?: (meshName: string, multiSelect: boolean) => void;
}

/**
 * Escena 3D reutilizable entre Studio Viewport3D y InteractiveLessonPlayer.
 * Renderiza modelos GLB/GLTF reales con soporte de opacidad, visibilidad, resaltado y animaciones GLTF.
 */
export const AnatomyScene3D: React.FC<AnatomyScene3DProps> = ({
    modelBlobUrl,
    meshStates,
    selectedMeshNames = [],
    showWireframe = false,
    showProceduralFallback = false,
    activeAnimation = null,
    onStructuresDetected,
    onMeshClick,
}) => {
    const [gltf, setGltf] = useState<GLTF | null>(null);
    const mixerRef = useRef<THREE.AnimationMixer | null>(null);

    useEffect(() => {
        if (!modelBlobUrl) {
            setGltf(null);
            mixerRef.current = null;
            if (showProceduralFallback) {
                onStructuresDetected?.(PROCEDURAL_NAMES, []);
            }
            return;
        }

        let cancelled = false;
        const loader = new GLTFLoader();
        loader.load(
            modelBlobUrl,
            (loaded) => {
                if (cancelled) return;
                const structures: string[] = [];
                loaded.scene.traverse((obj: THREE.Object3D) => {
                    const mesh = obj as THREE.Mesh;
                    if (mesh.isMesh) {
                        if (!mesh.name) {
                            mesh.name = `mesh_${structures.length + 1}`;
                        }
                        structures.push(mesh.name);
                        if (mesh.material) {
                            mesh.material = Array.isArray(mesh.material)
                                ? mesh.material.map((m) => m.clone())
                                : mesh.material.clone();
                        }
                    }
                });
                mixerRef.current = loaded.animations?.length ? new THREE.AnimationMixer(loaded.scene) : null;
                setGltf(loaded);
                onStructuresDetected?.(
                    Array.from(new Set(structures)),
                    (loaded.animations || []).map((c, idx) => c.name || `animation_${idx + 1}`)
                );
            },
            undefined,
            () => {
                if (!cancelled) setGltf(null);
            }
        );

        return () => {
            cancelled = true;
        };
    }, [modelBlobUrl]);

    // Aplicar visibilidad, opacidad, wireframe y highlight sobre mallas GLTF reales
    useEffect(() => {
        if (!gltf) return;
        const selectedSet = new Set(selectedMeshNames);

        gltf.scene.traverse((obj: THREE.Object3D) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;

            const state = meshStates[mesh.name] || { visible: true, opacity: 1.0 };
            const isSelected = selectedSet.has(mesh.name);
            mesh.visible = state.visible;

            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            materials.forEach((mat) => {
                const std = mat as THREE.MeshStandardMaterial;
                if (!std) return;
                std.transparent = state.opacity < 0.99;
                std.opacity = state.opacity;
                std.depthWrite = state.opacity >= 0.99;
                std.wireframe = showWireframe;
                if (std.emissive) {
                    const hex = state.highlightColor || (isSelected ? '#0288d1' : '#000000');
                    std.emissive.set(hex);
                    std.emissiveIntensity = state.highlightColor ? 0.8 : isSelected ? 0.4 : 0.0;
                }
                std.needsUpdate = true;
            });
        });
    }, [gltf, meshStates, selectedMeshNames, showWireframe]);

    // Sincronizar AnimationMixer al tiempo exacto del Master Clock
    useEffect(() => {
        if (!gltf || !mixerRef.current || !activeAnimation) return;
        const clip = gltf.animations.find((c, i) => (c.name || `animation_${i + 1}`) === activeAnimation.clipName);
        if (!clip) return;

        mixerRef.current.stopAllAction();
        const action = mixerRef.current.clipAction(clip);
        action.setLoop(activeAnimation.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
        action.play();
        const t = activeAnimation.loop && clip.duration > 0
            ? activeAnimation.localTime % clip.duration
            : Math.min(activeAnimation.localTime, clip.duration);
        mixerRef.current.setTime(t);
    }, [gltf, activeAnimation?.clipName, activeAnimation?.localTime, activeAnimation?.loop]);

    if (!modelBlobUrl && !showProceduralFallback) {
        return null;
    }

    if (gltf && modelBlobUrl) {
        return (
            <primitive
                object={gltf.scene}
                onClick={(e: any) => {
                    e.stopPropagation();
                    const meshName = e.object?.name;
                    if (meshName) {
                        onMeshClick?.(meshName, Boolean(e.shiftKey));
                    }
                }}
            />
        );
    }

    if (!showProceduralFallback) {
        return null;
    }

    const selectedSet = new Set(selectedMeshNames);
    return (
        <group>
            {PROCEDURAL_MESHES.map((mesh) => {
                const state = meshStates[mesh.name] || { visible: true, opacity: 1.0 };
                const isSelected = selectedSet.has(mesh.name);
                if (!state.visible) return null;

                const emissiveColor = state.highlightColor || (isSelected ? '#0288d1' : '#000000');
                const emissiveIntensity = state.highlightColor ? 0.8 : isSelected ? 0.4 : 0.0;

                return (
                    <mesh
                        key={mesh.name}
                        position={mesh.pos}
                        onClick={(e) => {
                            e.stopPropagation();
                            onMeshClick?.(mesh.name, e.shiftKey);
                        }}
                    >
                        <boxGeometry args={mesh.size} />
                        <meshStandardMaterial
                            color={mesh.defaultColor}
                            roughness={0.4}
                            metalness={0.1}
                            transparent={state.opacity < 0.99}
                            opacity={state.opacity}
                            wireframe={showWireframe}
                            emissive={emissiveColor}
                            emissiveIntensity={emissiveIntensity}
                        />
                    </mesh>
                );
            })}
        </group>
    );
};
