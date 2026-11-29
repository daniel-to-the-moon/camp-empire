/**
 * Host Q wip14 预览：官方静态 GLB 放进现有营地，给评审看贴图和模型。
 * 不改网格、不缩放、不烘焙帽子节点、不绑骨、不播动画、不塞进驾驶座。
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { findVariant } from '../data/models';
import { parkedCenter, stallById, type Stall } from '../shared/camp';
import { specOf, type VehicleSpec } from '../shared/kinematics';
import { DEFAULT_VARIANT } from '../shared/state';
import { toThree } from './vehicleView';

/** 与 assets/LEDGER.md 同一路径。加载用下面的字面量 URL，Vite 才会把它打进构建产物。 */
export const HOST_GLB_PATH = 'assets/characters/Host-Q-B-r3s2-wip14.glb';

export const HOST_PREVIEW_NAME = 'host-q-preview';

/**
 * 脚底世界高度。家位色块在 scene.ts 里画在 y = 0.008；
 * 再抬 2 mm，鞋底贴着垫地，不埋进色块，也不和色块共面闪烁。
 * 模型自身脚底仍是 y = 0，这里只平移整组。
 */
export const HOST_FEET_Y = 0.01;

/**
 * 相对「停好后的车身中心」。forward 沿车头，left 向左为正。
 * 2.6 m：车头右前方，在侧边帐滑门段（约到车头方向 1.6 m）之前，不进驾驶座。
 * −2.05 m：滑门侧离开车身。最宽车半宽 1.17 m，人物水平半径约 0.39 m，中间还留空。
 * 默认跟随镜头（含手机竖屏）看得到帽和胸口，车头不挡住。
 */
export const HOST_STAND_OFFSET = { forward: 2.6, left: -2.05 } as const;

/** 逻辑坐标上的站位与面朝。面朝默认跟随相机（车后上方那台）。 */
export function hostStandPose(spec: VehicleSpec, stall: Stall): { x: number; y: number; facing: number } {
  const [pcx, pcy] = parkedCenter(stall);
  const yaw = stall.yaw;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const { forward, left } = HOST_STAND_OFFSET;
  const x = pcx + forward * c - left * s;
  const y = pcy + forward * s + left * c;
  const back = 13 + spec.lengthM / 4;
  const camX = pcx - c * back;
  const camY = pcy - s * back;
  return { x, y, facing: Math.atan2(camY - y, camX - x) };
}

/**
 * glTF 的 baseColor 是 sRGB。GLTFLoader 会标 SRGBColorSpace；这里再写一次，
 * 避免贴图被当成线性色后发灰。不改粗糙度、金属度，不加灯。
 */
export function applyHostBaseColor(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const map = (mat as THREE.MeshStandardMaterial).map;
      if (!map) continue;
      map.colorSpace = THREE.SRGBColorSpace;
      map.needsUpdate = true;
    }
  });
}

/** 只动整组的位置和朝向。scale 保持 1，子节点（含 HostCap）的变换不动。 */
export function placeHostPreview(root: THREE.Object3D, spec: VehicleSpec, stall: Stall): void {
  const pose = hostStandPose(spec, stall);
  root.position.copy(toThree(pose.x, pose.y, HOST_FEET_Y));
  root.rotation.set(0, pose.facing + Math.PI / 2, 0);
  root.scale.set(1, 1, 1);
  root.name = HOST_PREVIEW_NAME;
}

function hostGlbUrl(): string {
  return new URL('../../assets/characters/Host-Q-B-r3s2-wip14.glb', import.meta.url).href;
}

export function loadHostPreview(): Promise<THREE.Group> {
  const variant = findVariant(DEFAULT_VARIANT);
  if (!variant) return Promise.reject(new Error(`missing variant ${DEFAULT_VARIANT}`));
  const loader = new GLTFLoader();
  return loader.loadAsync(hostGlbUrl()).then((gltf) => {
    const root = gltf.scene;
    applyHostBaseColor(root);
    placeHostPreview(root, specOf(variant), stallById('home'));
    return root;
  });
}
