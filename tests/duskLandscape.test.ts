import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { addDuskLandscape, createDuskYard, inLake, LAKE, LAKE_RIPPLE_PERIOD } from '../src/client/duskLandscape';
import { GATE, ROAD, STALLS, WORLD } from '../src/shared/camp';
import { followCam, overviewCam } from '../src/shared/camview';

// 只检查几何、布光与分批，不拿网格数冒充整帧 WebGL 计数或视觉评分。
const scene = new THREE.Scene();
const renderer: Pick<THREE.WebGLRenderer, 'toneMapping' | 'toneMappingExposure'> = {
  toneMapping: THREE.NoToneMapping, toneMappingExposure: 1,
};
const landscape = addDuskLandscape(scene, renderer);
scene.updateMatrixWorld(true);
const earth = scene.getObjectByName('field-earth-and-ridges') as THREE.Mesh;
const wheat = scene.getObjectByName('wheat-rows') as THREE.Mesh;
const clouds = scene.getObjectByName('pink-cloud-banks') as THREE.InstancedMesh;
const lake = scene.getObjectByName('lake-water') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
const down = new THREE.Vector3(0, -1, 0);
const earthHit = (x: number, z: number) =>
  new THREE.Raycaster(new THREE.Vector3(x, 100, z), down).intersectObject(earth, false)[0];
const groundAt = (x: number, z: number) => earthHit(x, z)?.point.y;

function* triangles(mesh: THREE.Mesh) {
  const { index } = mesh.geometry;
  const pos = mesh.geometry.getAttribute('position');
  const vertex = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
  for (let i = 0; i < (index?.count ?? pos.count); i += 3) yield new THREE.Triangle(vertex(i), vertex(i + 1), vertex(i + 2));
}

describe('黄昏麦田', () => {
  it('四面都有接地的麦垄，整片三角面都避开围栏内与大门外的通道', () => {
    const { minX, maxX, minY, maxY } = WORLD;
    const yard = new THREE.Box3(new THREE.Vector3(minX, -10, -maxY), new THREE.Vector3(maxX, 10, -minY));
    const approach = new THREE.Box3(new THREE.Vector3(GATE.x - GATE.width / 2, -10, -minY),
      new THREE.Vector3(GATE.x + GATE.width / 2, 10, 400));
    const roots = new Map<string, THREE.Vector3>();
    for (const tri of triangles(wheat)) {
      if (yard.intersectsTriangle(tri) || approach.intersectsTriangle(tri)) throw new Error(`麦垄侵入通行面：${tri.a.toArray()}`);
      for (const v of [tri.a, tri.b, tri.c]) {
        if (v.y < 0) throw new Error('麦垄穿过地表');
        if (v.y !== 0) continue;
        const side = v.z < -maxY ? '北' : v.z > -minY ? '南' : v.x < minX ? '西' : '东';
        roots.set(side, v);
      }
    }
    expect(roots.size).toBe(4);
    for (const [side, v] of roots) expect(groundAt(v.x, v.z), side).toBeCloseTo(v.y);
  });

  it('相邻麦垄的主体都有连续高低穗簇，根部色和穗尖高度不整排复制', () => {
    const p = wheat.geometry.getAttribute('position'), c = wheat.geometry.getAttribute('color');
    // 北田正中的两垄；跳过围栏边的单株，不能只靠竖几根麦穗让整块平板通过。
    function profile(left: number) {
      const crest = new Map<number, number>();
      const base = new Set<string>();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        if (z >= -WORLD.maxY - 3 || x < left || x >= left + 4) continue;
        crest.set(z, Math.max(crest.get(z) ?? 0, y));
        if (y === 0) base.add([c.getX(i), c.getY(i), c.getZ(i)].join(','));
      }
      const h = [...crest].sort(([a], [b]) => a - b).map(([, y]) => y);
      // 美术提案的结构回归：至少三次可见起伏，不锁定随机相位或逐点造型。
      expect(h.filter((y, i) => y > h[i - 1] + 0.25 && y > h[i + 1] + 0.25).length).toBeGreaterThanOrEqual(3);
      expect(base.size).toBeGreaterThan(0);
      return { peak: Math.max(...h), base };
    }
    const first = profile(0), next = profile(4);
    expect(first.base).not.toEqual(next.base);
    expect(first.peak).not.toBeCloseTo(next.peak, 2);
  });

  it('场坪中心比边缘暗，四边在围栏处接回田土色，整个过渡共用一个地坪', () => {
    const yard = createDuskYard();
    expect(yard.material.vertexColors).toBe(true);
    const pos = yard.geometry.getAttribute('position'), color = yard.geometry.getAttribute('color');
    const soil = earth.geometry.getAttribute('color');
    const outer = new THREE.Vector3().fromBufferAttribute(soil, earthHit(WORLD.maxX + 1, 0).face!.a);
    const edges = new Set<string>();
    let inner = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), rgb = new THREE.Vector3().fromBufferAttribute(color, i);
      const at = [x === WORLD.minX, x === WORLD.maxX, z === -WORLD.maxY, z === -WORLD.minY];
      if (at.some(Boolean)) {
        at.forEach((yes, side) => { if (yes) edges.add(String(side)); });
        expect(rgb).toEqual(outer);
      } else {
        inner++;
        expect(rgb.x).toBeGreaterThan(rgb.y);
        expect(rgb.y).toBeGreaterThan(rgb.z);
        expect(rgb.x).toBeLessThan(outer.x);
        expect(rgb.y).toBeLessThan(outer.y);
      }
    }
    expect(edges.size).toBe(4);
    expect(inner).toBeGreaterThan(0);
  });

  it('田外各方位都有上升的实坡面，田土不铺到车位上', () => {
    for (const s of STALLS) expect(groundAt(s.cx, -s.cy)).toBeUndefined();
    // 半径 130 m 在第一条脊和谷底之间；避开分段顶点，检验实际三角面而非顶点高度。
    for (let i = 0; i < 24; i++) {
      const a = (i + 0.5) * Math.PI / 12;
      expect(groundAt(130 * Math.cos(a), 130 * Math.sin(a))).toBeGreaterThan(0);
    }
  });

  it('东面第一道山脊之前已分出坡脚与受光的坡肩，不靠被遮住的背坡分色', () => {
    const foot = earthHit(88, 1.5), shoulder = earthHit(117, 1.5);
    expect(foot.point.y).toBeGreaterThan(0);
    expect(shoulder.point.y).toBeGreaterThan(foot.point.y);
    const colors = earth.geometry.getAttribute('color');
    expect(colors.getX(shoulder.face!.a)).toBeGreaterThan(colors.getX(foot.face!.a));
    expect(colors.getY(shoulder.face!.a)).toBeGreaterThan(colors.getY(foot.face!.a));
  });

  it('斜阳投长影，雾不抹掉俯瞰位的车，天光不遮写前景深度', () => {
    expect(renderer.toneMapping).not.toBe(THREE.NoToneMapping);
    const sun = scene.children.find((o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight)!;
    expect(sun.castShadow).toBe(true);
    expect(sun.color.r).toBeGreaterThan(sun.color.b);
    const toSun = sun.position.clone().sub(sun.target.position);
    expect(toSun.y).toBeGreaterThan(0);
    expect(Math.hypot(toSun.x, toSun.z)).toBeGreaterThan(toSun.y); // 竖直物体的地面投影长于本身
    const fog = scene.fog as THREE.Fog;
    const eye = new THREE.Vector3(...overviewCam().pos);
    for (const x of [WORLD.minX, WORLD.maxX]) for (const y of [WORLD.minY, WORLD.maxY]) {
      expect(eye.distanceTo(new THREE.Vector3(x, 0, -y))).toBeLessThan(fog.near);
    }
    const sky = scene.getObjectByName('dusk-sky') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    expect(sky.material.depthWrite).toBe(false);
    expect(sky.material.uniforms.horizon.value).toEqual(fog.color);
    expect(sky.material.uniforms.zenith.value).not.toEqual(fog.color);
  });

  it('沿直道向东跟随时能越过缓丘看到云，不依赖换镜头或禁用雾', () => {
    const w = followCam({ x: 0, y: -ROAD.centerR, h: 1.5, yaw: 0 }); // 约 6 m 长车，与客户端一样取车长 / 4
    const cam = new THREE.PerspectiveCamera(w.fov, 1280 / 800, w.near, 400);
    cam.position.set(...w.pos);
    cam.lookAt(...w.look);
    cam.updateMatrixWorld();
    // 不以「有一个云心没被挡住」代替横向的天空开口。三个采样点都是地形遮挡检查，不是截图评分。
    for (const x of [-0.4, 0, 0.4]) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(x, 0.95), cam);
      expect(ray.intersectObject(earth, false)).toHaveLength(0);
    }
    expect(clouds.isInstancedMesh).toBe(true);
    expect(clouds.count).toBeGreaterThan(1);
    let seen = false;
    for (let i = 0; i < clouds.count; i++) {
      const m = new THREE.Matrix4();
      clouds.getMatrixAt(i, m);
      const center = new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(clouds.matrixWorld);
      const ndc = center.clone().project(cam);
      if (Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z)) > 1) continue;
      const ray = new THREE.Raycaster(cam.position, center.clone().sub(cam.position).normalize(), cam.near, cam.far);
      const hits = ray.intersectObjects([earth, clouds]);
      if (hits[0]?.object === clouds) seen = true;
    }
    expect(seen).toBe(true);
  });

  it('天空、坡地、麦田、云、湖各一批，不重复投影；云面数按实例倍数计', () => {
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => { if (o instanceof THREE.Mesh) meshes.push(o); });
    expect(meshes).toHaveLength(5);
    let total = 0;
    for (const mesh of meshes) {
      expect(Array.isArray(mesh.material)).toBe(false);
      expect(mesh.castShadow).toBe(false);
      const g = mesh.geometry;
      total += (g.index?.count ?? g.getAttribute('position').count) / 3 * (mesh instanceof THREE.InstancedMesh ? mesh.count : 1);
    }
    // 至多 110 垄 ×（穗面 5 × 6 − 首尾收尖 4 + 单株 6）+ 11 云 × 80 + 坡地 328 + 天空 12 = 4740；
    // 湖 30 段 ×（2 圈环带 × 2 + 中心扇 1）= 150，湖边少种的垄只会让总数更小。
    expect(total).toBeLessThanOrEqual(4740 + 150);
  });

  it('湖面：一个网格一种着色器材质，无贴图、不投影，略高于地表不共面', () => {
    expect(lake).toBeDefined();
    expect(lake.material).toBeInstanceOf(THREE.ShaderMaterial);
    expect(lake.castShadow).toBe(false);
    expect(lake.material.transparent).toBe(false);
    for (const u of Object.values(lake.material.uniforms)) expect(u.value).not.toBeInstanceOf(THREE.Texture);
    expect(lake.material.fog).toBe(true);
    const pos = lake.geometry.getAttribute('position');
    const deep = lake.geometry.getAttribute('deep');
    let rim = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ground = groundAt(x, z);
      expect(ground).toBeDefined();
      expect(y - ground!).toBeGreaterThanOrEqual(0.05); // 远处深度精度仍分得开，不闪烁
      expect(Math.abs(x) > WORLD.maxX || -z > WORLD.maxY).toBe(true); // 整片在围栏外
      if (deep.getX(i) === 0) rim++;
    }
    expect(rim).toBe(LAKE.rim);
    // 面朝上：所有三角形法线 y > 0，从上方看得见
    for (const tri of triangles(lake)) expect(tri.getNormal(new THREE.Vector3()).y).toBeGreaterThan(0.99);
  });

  it('岸线由浅到深：湖心深度属性最大，岸上为 0', () => {
    const deep = lake.geometry.getAttribute('deep');
    const values = Array.from({ length: deep.count }, (_, i) => deep.getX(i));
    expect(Math.max(...values)).toBe(1);
    expect(Math.min(...values)).toBe(0);
    expect(new Set(values).size).toBeGreaterThanOrEqual(3);
  });

  it('麦垄绕开湖岸，西北角仍有麦田接到湖边', () => {
    const p = wheat.geometry.getAttribute('position');
    let nearShore = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      expect(inLake(x, z, 1), `${x},${z}`).toBe(false);
      if (inLake(x, z, 4)) nearShore++;
    }
    expect(nearShore).toBeGreaterThan(0);
  });

  it('波纹随时间推进，按周期取模不跳变', () => {
    landscape.tick(12.5);
    expect(lake.material.uniforms.time.value).toBeCloseTo(12.5);
    landscape.tick(LAKE_RIPPLE_PERIOD * 3 + 12.5);
    expect(lake.material.uniforms.time.value).toBeCloseTo(12.5);
    // 每列波的角频率乘周期都是 2π 的整数倍，取模前后相位一致
    for (const name of ['waveA', 'waveB']) {
      const turns = lake.material.uniforms[name].value.z * LAKE_RIPPLE_PERIOD / (2 * Math.PI);
      expect(turns).toBeCloseTo(Math.round(turns), 6);
    }
  });

  it('向西行驶在北直道上看得到湖', () => {
    const w = followCam({ x: 0, y: ROAD.centerR, h: 1.5, yaw: Math.PI });
    const cam = new THREE.PerspectiveCamera(w.fov, 1280 / 800, w.near, 400);
    cam.position.set(...w.pos);
    cam.lookAt(...w.look);
    cam.updateMatrixWorld();
    const pos = lake.geometry.getAttribute('position');
    let inView = 0;
    for (let i = 0; i < pos.count; i++) {
      const ndc = new THREE.Vector3().fromBufferAttribute(pos, i).project(cam);
      if (Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z)) <= 1) inView++;
    }
    expect(inView).toBeGreaterThan(pos.count / 4);
  });
});
