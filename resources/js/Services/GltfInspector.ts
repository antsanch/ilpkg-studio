import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';

export interface GltfInspectionResult {
    structures: string[];
    animations: string[];
}

/**
 * Inspecciona un modelo GLB/GLTF en memoria para extraer sus mallas y clips de animación.
 */
export class GltfInspector {
    public static async inspectBlob(blob: Blob): Promise<GltfInspectionResult> {
        const url = URL.createObjectURL(blob);
        const loader = new GLTFLoader();

        try {
            const gltf = await loader.loadAsync(url);
            const structureSet = new Set<string>();

            gltf.scene.traverse((obj: THREE.Object3D) => {
                if ((obj as THREE.Mesh).isMesh && obj.name) {
                    structureSet.add(obj.name);
                }
            });

            if (structureSet.size === 0) {
                let meshIdx = 1;
                gltf.scene.traverse((obj: THREE.Object3D) => {
                    if ((obj as THREE.Mesh).isMesh) {
                        const fallbackName = `mesh_${meshIdx++}`;
                        obj.name = fallbackName;
                        structureSet.add(fallbackName);
                    }
                });
            }

            const animations = (gltf.animations || [])
                .map((clip, i) => clip.name || `animation_${i + 1}`);

            return {
                structures: Array.from(structureSet),
                animations,
            };
        } finally {
            URL.revokeObjectURL(url);
        }
    }
}
