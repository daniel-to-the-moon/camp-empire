/**
 * Host Q 预览：游戏加载的是 Tripo P2.0 原生 2K 贴图中模。
 * wip14 文件仍在仓库里，但不是进局看到的那一个。
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { findVariant, ALL_VARIANTS } from '../src/data/models';
import { computeLayout } from '../src/geometry/layout';
import {
  applyHostBaseColor,
  HOST_CAP_HEIGHT,
  HOST_FEET_Y,
  HOST_GLB_PATH,
  HOST_PREVIEW_NAME,
  HOST_STAND_OFFSET,
  HOST_WIP14_GLB_PATH,
  hostStandPose,
  hostUniformScale,
  placeHostPreview,
} from '../src/client/hostPreview';
import { stallById, stallRect, staticShapes } from '../src/shared/camp';
import { followCam, overviewCam } from '../src/shared/camview';
import { firstHit, pointInPoly, polyCircleOverlap, type Pt } from '../src/shared/geom2d';
import { bodyCenter, footprint, specOf } from '../src/shared/kinematics';
import { parkedPose } from '../src/shared/parking';
import { DEFAULT_VARIANT } from '../src/shared/state';

const P20_SHA256 = 'b4e75e00e018b86956e291849c4721e269221314d74afad9a2538e59febbdde0';
const WIP14_SHA256 = '16ddaeefe4d08b719f24908d2229a982953d06d13e163290c982bb50d801c920';

interface GltfJson {
  nodes?: Array<{ name?: string; mesh?: number; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }>;
  meshes?: Array<{ name?: string; primitives: Array<{ attributes: Record<string, number>; indices?: number }> }>;
  accessors?: Array<{ count?: number; componentType?: number; type?: string }>;
  skins?: unknown;
  animations?: unknown[];
}

function parseGlb(buf: Uint8Array): GltfJson {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  expect(String.fromCharCode(buf[0], buf[1], buf[2], buf[3])).toBe('glTF');
  const jsonLen = view.getUint32(12, true);
  const jsonType = view.getUint32(16, true);
  expect(jsonType).toBe(0x4e4f534a);
  return JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jsonLen))) as GltfJson;
}

function asBytes(data: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return copy;
}

async function sha256Hex(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function triangleCount(doc: GltfJson): number {
  let n = 0;
  for (const mesh of doc.meshes ?? []) {
    for (const prim of mesh.primitives) {
      const index = prim.indices;
      expect(index).toBeTypeOf('number');
      const acc = doc.accessors?.[index!];
      expect(acc?.count).toBeTypeOf('number');
      expect(acc!.count! % 3).toBe(0);
      n += acc!.count! / 3;
    }
  }
  return n;
}

/** 水平半径：各 POSITION 包围盒离原点的最大水平距离。 */
function horizontalRadius(doc: GltfJson): number {
  let r = 0;
  for (const mesh of doc.meshes ?? []) {
    for (const prim of mesh.primitives) {
      const acc = doc.accessors?.[prim.attributes.POSITION];
      const min = (acc as { min?: number[] } | undefined)?.min;
      const max = (acc as { max?: number[] } | undefined)?.max;
      expect(min).toBeDefined();
      expect(max).toBeDefined();
      for (const x of [min![0], max![0]]) {
        for (const z of [min![2], max![2]]) r = Math.max(r, Math.hypot(x, z));
      }
    }
  }
  return r;
}

function project(pos: [number, number, number], look: [number, number, number], point: [number, number, number], aspect: number, fovDeg: number) {
  const eye = { x: pos[0], y: pos[1], z: pos[2] };
  const fwd = { x: look[0] - eye.x, y: look[1] - eye.y, z: look[2] - eye.z };
  const fl = Math.hypot(fwd.x, fwd.y, fwd.z);
  fwd.x /= fl; fwd.y /= fl; fwd.z /= fl;
  const up = { x: 0, y: 1, z: 0 };
  const right = {
    x: fwd.y * up.z - fwd.z * up.y,
    y: fwd.z * up.x - fwd.x * up.z,
    z: fwd.x * up.y - fwd.y * up.x,
  };
  const rl = Math.hypot(right.x, right.y, right.z);
  right.x /= rl; right.y /= rl; right.z /= rl;
  const camUp = {
    x: right.y * fwd.z - right.z * fwd.y,
    y: right.z * fwd.x - right.x * fwd.z,
    z: right.x * fwd.y - right.y * fwd.x,
  };
  const rel = { x: point[0] - eye.x, y: point[1] - eye.y, z: point[2] - eye.z };
  const x = rel.x * right.x + rel.y * right.y + rel.z * right.z;
  const y = rel.x * camUp.x + rel.y * camUp.y + rel.z * camUp.z;
  const z = -(rel.x * fwd.x + rel.y * fwd.y + rel.z * fwd.z);
  const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
  return { x: (x / -z) * f / aspect, y: (y / -z) * f, depth: -z };
}

const glb = asBytes(readFileSync(HOST_GLB_PATH));
const doc = parseGlb(glb);

describe('游戏预览加载的 Tripo P2.0 2K 文件', () => {
  it('字节与官方 SHA256 一致', async () => {
    expect(HOST_GLB_PATH).toBe('assets/characters/p20_r3_textured_2k.glb');
    expect(glb.byteLength).toBe(1753532);
    expect(await sha256Hex(glb)).toBe(P20_SHA256);
  });

  it('单网格、约 17661 三角、脚底 y=0、导入高度 1 m、无骨架无动画', () => {
    expect(doc.meshes).toHaveLength(1);
    expect(doc.skins).toBeUndefined();
    expect(doc.animations ?? []).toHaveLength(0);
    expect(triangleCount(doc)).toBe(17661);
    const positions = (doc.meshes ?? []).flatMap((mesh) =>
      mesh.primitives.map((prim) => doc.accessors?.[prim.attributes.POSITION] as { min: number[]; max: number[] }),
    );
    expect(positions).toHaveLength(1);
    const feet = positions[0].min[1];
    const capTop = positions[0].max[1];
    expect(feet).toBe(0);
    expect(capTop).toBe(1);
    expect(hostUniformScale(capTop - feet)).toBeCloseTo(HOST_CAP_HEIGHT, 6);
    for (const mesh of doc.meshes ?? []) {
      for (const prim of mesh.primitives) {
        expect(prim.attributes.TEXCOORD_0).toBeTypeOf('number');
        expect(prim.attributes.JOINTS_0).toBeUndefined();
      }
    }
  });
});

describe('保留的 wip14 文件不再作为游戏默认模型', () => {
  it('字节仍是原来的 SHA256', async () => {
    const kept = asBytes(readFileSync(HOST_WIP14_GLB_PATH));
    expect(kept.byteLength).toBe(2137392);
    expect(await sha256Hex(kept)).toBe(WIP14_SHA256);
    expect(HOST_WIP14_GLB_PATH).not.toBe(HOST_GLB_PATH);
  });
});

describe('家位站位', () => {
  const variant = findVariant(DEFAULT_VARIANT)!;
  const spec = specOf(variant);
  const home = stallById('home');
  const pose = hostStandPose(spec, home);
  const modelHeight = 1;
  const radius = horizontalRadius(doc) * hostUniformScale(modelHeight);

  it('站在家位垫地上，离开车身、岛、围栏和树，均匀缩放到帽顶 1.32 m', () => {
    const center: Pt = [pose.x, pose.y];
    expect(pointInPoly(center, stallRect(home))).toBe(true);
    expect(radius).toBeGreaterThan(0.2);
    expect(radius).toBeLessThan(0.5);
    const body = footprint(spec, parkedPose(spec, home), 0.05);
    expect(polyCircleOverlap(body, center, radius)).toBe(false);
    const box: Pt[] = [
      [center[0] - radius, center[1] - radius],
      [center[0] + radius, center[1] - radius],
      [center[0] + radius, center[1] + radius],
      [center[0] - radius, center[1] + radius],
    ];
    expect(firstHit(box, staticShapes())).toBeNull();
    const lay = computeLayout(variant);
    expect(HOST_STAND_OFFSET.forward).toBeGreaterThan(lay.slidingDoor.zStart);
    expect(Math.abs(HOST_STAND_OFFSET.left) - spec.widthM / 2).toBeGreaterThan(radius);

    const group = new THREE.Group();
    placeHostPreview(group, spec, home, modelHeight, 0);
    expect(group.name).toBe(HOST_PREVIEW_NAME);
    expect(group.position.y).toBeCloseTo(HOST_FEET_Y, 6);
    expect(group.scale.x).toBeCloseTo(HOST_CAP_HEIGHT, 6);
    expect(group.scale.y).toBe(group.scale.x);
    expect(group.scale.z).toBe(group.scale.x);
    expect(group.rotation.x).toBe(0);
    expect(group.rotation.z).toBe(0);
    expect(group.rotation.y).toBeCloseTo(pose.facing + Math.PI / 2, 6);
  });

  it('每款车停在家位时都不会压到人物', () => {
    const center: Pt = [pose.x, pose.y];
    for (const v of ALL_VARIANTS) {
      const s = specOf(v);
      expect(polyCircleOverlap(footprint(s, parkedPose(s, home), 0.02), center, radius)).toBe(false);
    }
  });

  it('默认跟随和俯瞰都能看到帽与脚', () => {
    const parked = parkedPose(spec, home);
    const [cx, cy] = bodyCenter(spec, parked);
    const follow = followCam({ x: cx, y: cy, yaw: parked.yaw, h: spec.lengthM / 4 });
    const overview = overviewCam();
    const aspects = [1280 / 800, 390 / 844];
    for (const aspect of aspects) {
      for (const cam of [follow, overview]) {
        for (const height of [0.02, 1.3]) {
          const p = project(cam.pos, cam.look, [pose.x, height, -pose.y], aspect, cam.fov);
          expect(Math.abs(p.x)).toBeLessThan(0.9);
          expect(Math.abs(p.y)).toBeLessThan(0.9);
          expect(p.depth).toBeGreaterThan(0.5);
        }
      }
    }
  });
});

it('basecolor 贴图标成 sRGB，不改材质参数', () => {
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.58, metalness: 0 });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  const root = new THREE.Group();
  root.add(mesh);
  applyHostBaseColor(root);
  expect(tex.colorSpace).toBe(THREE.SRGBColorSpace);
  expect(mat.roughness).toBeCloseTo(0.58, 5);
  expect(mat.metalness).toBe(0);
  expect(mat.map).toBe(tex);
  expect(mesh.castShadow).toBe(false);
  tex.dispose();
  mat.dispose();
});
