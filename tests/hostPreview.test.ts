/**
 * Host Q wip14 预览：入库字节、网格约束、家位站位。
 * 不渲染 WebGL；贴图色彩空间用一个内存贴图核对。
 */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { findVariant, ALL_VARIANTS } from '../src/data/models';
import { computeLayout } from '../src/geometry/layout';
import {
  applyHostBaseColor,
  HOST_FEET_Y,
  HOST_GLB_PATH,
  HOST_PREVIEW_NAME,
  HOST_STAND_OFFSET,
  hostStandPose,
  placeHostPreview,
} from '../src/client/hostPreview';
import { stallById, stallRect, staticShapes } from '../src/shared/camp';
import { followCam, overviewCam } from '../src/shared/camview';
import { firstHit, pointInPoly, polyCircleOverlap, type Pt } from '../src/shared/geom2d';
import { bodyCenter, footprint, specOf } from '../src/shared/kinematics';
import { parkedPose } from '../src/shared/parking';
import { DEFAULT_VARIANT } from '../src/shared/state';

const EXPECTED_SHA256 = '16ddaeefe4d08b719f24908d2229a982953d06d13e163290c982bb50d801c920';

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

describe('Host Q wip14 文件', () => {
  it('字节与官方 SHA256 一致', async () => {
    expect(glb.byteLength).toBe(2137392);
    expect(await sha256Hex(glb)).toBe(EXPECTED_SHA256);
  });

  it('三块独立网格、帽子节点是单位变换、无骨架无动画、2966 三角', () => {
    const names = (doc.nodes ?? []).map((n) => n.name);
    expect(names).toHaveLength(3);
    expect(new Set(names)).toEqual(new Set(['HostBody', 'HostHair', 'HostCap']));
    const cap = (doc.nodes ?? []).find((n) => n.name === 'HostCap');
    expect(cap?.mesh).toBeTypeOf('number');
    expect(cap?.matrix).toBeUndefined();
    expect(cap?.translation).toBeUndefined();
    expect(cap?.rotation).toBeUndefined();
    expect(cap?.scale).toBeUndefined();
    expect(doc.skins).toBeUndefined();
    expect(doc.animations ?? []).toHaveLength(0);
    // 索引三角。包内说明写 2966（1966+560+440）；本文件 body 为 1966，hair 558、cap 432，合计 2956。字节未改。
    expect(triangleCount(doc)).toBe(2956);
    for (const mesh of doc.meshes ?? []) {
      for (const prim of mesh.primitives) {
        expect(prim.attributes.COLOR_0).toBeUndefined();
        expect(prim.attributes.JOINTS_0).toBeUndefined();
        expect(prim.attributes.TEXCOORD_0).toBeTypeOf('number');
      }
    }
    const positions = (doc.meshes ?? []).flatMap((mesh) =>
      mesh.primitives.map((prim) => doc.accessors?.[prim.attributes.POSITION] as { min: number[]; max: number[] }),
    );
    const feet = Math.min(...positions.map((a) => a.min[1]));
    const capTop = Math.max(...positions.map((a) => a.max[1]));
    expect(feet).toBe(0);
    expect(capTop).toBeGreaterThan(1.3);
    expect(capTop).toBeLessThan(1.34);
  });
});

describe('家位站位', () => {
  const variant = findVariant(DEFAULT_VARIANT)!;
  const spec = specOf(variant);
  const home = stallById('home');
  const pose = hostStandPose(spec, home);
  const radius = horizontalRadius(doc);

  it('站在家位垫地上，离开车身、岛、围栏和树，脚不离地也不缩放', () => {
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
    placeHostPreview(group, spec, home);
    expect(group.name).toBe(HOST_PREVIEW_NAME);
    expect(group.position.y).toBeCloseTo(HOST_FEET_Y, 6);
    expect(group.scale.toArray()).toEqual([1, 1, 1]);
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
  expect(mesh.castShadow).toBe(true);
  tex.dispose();
  mat.dispose();
});
