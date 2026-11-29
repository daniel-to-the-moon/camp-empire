/**
 * Host Q 预览：游戏里默认放 Tripo P2.0 原生 2K 贴图中模，对照贴图在营地灯光下的效果。
 * 不是造型过关，也不是 3000 面以内的游戏低模。不改网格、不改贴图、不重烘焙、不绑骨、不播动画。
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { findVariant } from '../data/models';
import { parkedCenter, stallById, type Stall } from '../shared/camp';
import { specOf, type VehicleSpec } from '../shared/kinematics';
import { DEFAULT_VARIANT } from '../shared/state';
import { toThree } from './vehicleView';

/** 游戏预览实际加载的文件。加载用下面的字面量 URL，Vite 才会把它打进构建产物。 */
export const HOST_GLB_PATH = 'assets/characters/p20_r3_textured_2k.glb';

/** 上一版 H3.5 低模。文件还在，游戏默认不再加载。 */
export const HOST_WIP14_GLB_PATH = 'assets/characters/Host-Q-B-r3s2-wip14.glb';

export const HOST_PREVIEW_NAME = 'host-q-preview';

/** 帽顶目标高度。这套 GLB 导入高度是 1 m，整组均匀缩放到约 1.32 m，对齐之前预览和车模。 */
export const HOST_CAP_HEIGHT = 1.32;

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

/** 导入高度（米）→ 均匀缩放，三轴同一个倍数。 */
export function hostUniformScale(modelHeight: number): number {
  return HOST_CAP_HEIGHT / modelHeight;
}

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
    // 17661 面只在主通道画一次。再进阴影通道会把整场三角再加一倍。预览受现有光照，不另铸阴影。
    mesh.castShadow = false;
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

/**
 * 整组摆位。modelHeight / footY 是加载后、缩放前的包围盒（这套文件是 1 m、脚底 0）。
 * glTF 为 Y-up、+Z 朝前；rotation.y 让模型 +Z 朝向跟随镜头。三轴同一个缩放，不改形。
 * 脚底本地 y 不是 0 时，把缩放后的脚底仍落到垫地上。
 */
export function placeHostPreview(
  root: THREE.Object3D,
  spec: VehicleSpec,
  stall: Stall,
  modelHeight: number,
  footY = 0,
): void {
  const pose = hostStandPose(spec, stall);
  const scale = hostUniformScale(modelHeight);
  root.position.copy(toThree(pose.x, pose.y, HOST_FEET_Y - footY * scale));
  root.rotation.set(0, pose.facing + Math.PI / 2, 0);
  root.scale.set(scale, scale, scale);
  root.name = HOST_PREVIEW_NAME;
}

function hostGlbUrl(): string {
  return new URL('../../assets/characters/p20_r3_textured_2k.glb', import.meta.url).href;
}

export function loadHostPreview(): Promise<THREE.Group> {
  const variant = findVariant(DEFAULT_VARIANT);
  if (!variant) return Promise.reject(new Error(`missing variant ${DEFAULT_VARIANT}`));
  const loader = new GLTFLoader();
  return loader.loadAsync(hostGlbUrl()).then((gltf) => {
    const root = gltf.scene;
    applyHostBaseColor(root);
    const box = new THREE.Box3().setFromObject(root);
    const height = box.max.y - box.min.y;
    if (!Number.isFinite(height) || height <= 0) throw new Error('Host Q 预览模型没有高度');
    placeHostPreview(root, specOf(variant), stallById('home'), height, box.min.y);
    return root;
  });
}
