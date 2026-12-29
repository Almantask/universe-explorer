import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshStandardMaterial, ShaderMaterial, SphereGeometry, BackSide, type IUniform } from 'three';
import { AIR, inAir, UNEVEN, type AirUniforms, type Painted } from './air';

/** The lie of the land around a stage, in metres. */
export interface Land {
  /** How high the ground is. Water stands at 0. */
  high(x: number, y: number): number;
  /** From 0 to 1, how much of it plants cover. */
  green(x: number, y: number): number;
}

/** Silt that is pale where it is dry, and dark where water has been, with moss and dead leaves where there are plants. */
const SILT: Painted = {
  shared: 'varying vec2 vLook;',
  vertexTop: 'attribute vec2 look;',
  bend: 'vLook = look;',
  fragmentTop: UNEVEN,
  colour: /* glsl */ `
    float away = length(vStage - eye);
    float near = exp(-away / 60.0);
    vec4 patches = grainAt(vStage * 0.0031);
    vec4 broad = grainAt(vStage * 0.021 + 0.3);
    vec4 clods = grainAt(vStage * 0.16);
    vec4 crumbs = grainAt(vStage * 1.1) * near;
    vec4 sand = grainAt(vStage * 6.3) * exp(-away / 9.0);
    float covered = clamp(vLook.x * 1.25 + 0.5 * broad.x + 0.35 * clods.x - 0.1 + 0.65 * smoothstep(30.0, 200.0, away), 0.0, 1.0);
    float damp = 1.0 - smoothstep(0.12, 0.75, vStage.z + 0.25 * broad.x + 0.12 * clods.x);
    vec3 silt = mix(vec3(0.235, 0.172, 0.11), vec3(0.335, 0.262, 0.178), 0.5 + 0.8 * broad.x + 0.4 * clods.x);
    silt *= 1.0 + 0.55 * crumbs.x + 0.4 * sand.x;
    vec3 litter = mix(vec3(0.075, 0.048, 0.026), vec3(0.155, 0.088, 0.042), clamp(0.5 + crumbs.x + 0.8 * sand.x, 0.0, 1.0));
    vec3 moss = mix(vec3(0.036, 0.062, 0.017), vec3(0.082, 0.122, 0.034), clamp(0.5 + 0.9 * clods.x + 0.7 * crumbs.x, 0.0, 1.0));
    vec3 floorOf = mix(litter, moss, smoothstep(-0.25, 0.35, clods.x + 0.6 * crumbs.x + 0.5 * broad.x + 0.3 * (1.0 - near)));
    diffuseColor.rgb = mix(silt, floorOf, smoothstep(0.25, 0.75, covered));
    // Woods, from too far away for single trees.
    float woods = smoothstep(90.0, 900.0, away) * smoothstep(0.35, 0.7, vLook.x + 0.45 * patches.x + 0.25 * broad.x);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028, 0.042, 0.016) * (1.0 + 0.7 * clods.x), woods);
    diffuseColor.rgb *= mix(1.0, 0.34, damp);`,
  rough: 'roughnessFactor = mix(1.0, 0.42 - 0.2 * smoothstep(0.1, -0.3, clods.x), damp);',
  normal: /* glsl */ `
    normal = uneven(normal, broad.yzw * 0.006 * exp(-away / 400.0) + clods.yzw * 0.014 * exp(-away / 150.0) + crumbs.yzw * mix(0.028, 0.012, damp) + sand.yzw * 0.03);`,
};

/** Ground in rings around a place, finer the nearer to it, all the way to the horizon. */
export function groundMesh(land: Land, air: AirUniforms, { rings, sectors, middle, far, painted = SILT, steep = 7.4 }: { rings: number; sectors: number; middle: readonly [number, number]; far: number; painted?: Painted; steep?: number }): Mesh {
  const count = (rings + 1) * sectors;
  const [places, looks] = [new Float32Array(3 * count), new Float32Array(2 * count)];
  // Even steps near the middle, and ever longer ones after that. The steeper, the finer near the middle.
  const at = (ring: number) => (far * (Math.exp((steep * ring) / rings) - 1)) / (Math.exp(steep) - 1);
  for (let ring = 0, i = 0; ring <= rings; ring++) {
    for (let sector = 0; sector < sectors; sector++, i++) {
      const turn = (2 * Math.PI * (sector + 0.5 * (ring % 2))) / sectors;
      const [x, y] = [middle[0] + at(ring) * Math.cos(turn), middle[1] + at(ring) * Math.sin(turn)];
      // The Earth is round, which hides the feet of what is far away.
      places.set([x, y, land.high(x, y) - at(ring) ** 2 / 1.28e7], 3 * i);
      looks.set([land.green(x, y), 0], 2 * i);
    }
  }
  const faces: number[] = [];
  for (let ring = 0; ring < rings; ring++) {
    for (let sector = 0; sector < sectors; sector++) {
      const next = (sector + 1) % sectors;
      const [a, b, c, d] = [ring * sectors + sector, ring * sectors + next, (ring + 1) * sectors + sector, (ring + 1) * sectors + next];
      if (ring % 2) faces.push(a, c, d, a, d, b);
      else faces.push(a, c, b, b, c, d);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(places, 3));
  shape.setAttribute('look', new BufferAttribute(looks, 2));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  const mesh = new Mesh(shape, inAir(new MeshStandardMaterial({ roughness: 1 }), air, painted));
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Clouds as they look from below, lit by a low Sun. `at` is where one looks from. */
export const CLOUDED = /* glsl */ `
  float puffs(vec2 at, float fine) {
    vec3 p = vec3(at * 0.00011, 0.37 + breeze * 0.00016);
    float d = grainAt(p).x + 0.5 * grainAt(p * 2.7 + 0.21).x + 0.27 * grainAt(p * 6.1 + 0.53).x;
    if (fine > 0.0) d += fine * (0.15 * grainAt(p * 14.3).x + 0.09 * grainAt(p * 33.0).x);
    return d;
  }
  vec3 cloudedSky(vec3 way, float fine) {
    vec3 sky = openSky(way);
    if (way.z < 0.012 || clouds <= 0.0) return sky;
    float far = 1900.0 / way.z;
    vec2 at = eye.xy + way.xy * far;
    float most = 0.72 - 1.05 * clouds;
    float d = puffs(at, fine) - most;
    float thick = smoothstep(0.0, 0.5, d);
    if (thick <= 0.0) return sky;
    // How much of the cloud the light has come through.
    float towards = puffs(at + sunWay.xy * 420.0, 0.6 * fine) - most;
    float lit = exp(-2.6 * max(0.0, towards)) * exp(-0.9 * max(0.0, d));
    float near = max(dot(way, sunWay), 0.0);
    vec3 cloud = mix(0.62 * mix(horizon, zenith, 0.6), horizon * 0.45 + sunlight * (0.2 + 0.5 * pow(near, 8.0) * (1.0 - 0.7 * thick)), lit);
    float seen = thick * exp(-far * haze * 0.16) * smoothstep(0.012, 0.09, way.z);
    return mix(sky, cloud, 0.94 * seen);
  }
`;

export function skyMesh(air: AirUniforms): Mesh<SphereGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    uniforms: air as Record<string, IUniform>,
    vertexShader: /* glsl */ `
      varying vec3 vWay;
      void main() {
        vWay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWay;
      ${AIR}
      ${CLOUDED}
      void main() {
        vec3 way = normalize(vWay);
        vec3 sky = cloudedSky(way, 1.0);
        float near = dot(way, sunWay);
        float hidden = clamp(1.6 * (dot(sky, vec3(0.33)) / dot(openSky(way), vec3(0.33)) - 0.7), 0.0, 1.0);
        sky += sunlight * (14.0 * smoothstep(0.99986, 0.9999, near) + 0.5 * pow(max(near, 0.0), 900.0));
        gl_FragColor = vec4(developed(sky), 1.0);
      }`,
    side: BackSide,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new Mesh(new SphereGeometry(10, 48, 32).rotateX(Math.PI / 2), material);
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  return mesh;
}

/** Still water along a line of places, that shows the sky and the dark of the far shore. */
export function waterMesh(air: AirUniforms, land: Land, line: readonly (readonly [number, number])[], wide: number): Mesh<BufferGeometry, ShaderMaterial> {
  const across = 14;
  const [places, depths, faces] = [[] as number[], [] as number[], [] as number[]];
  line.forEach(([x, y], i) => {
    const [[ax, ay], [bx, by]] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const long = Math.hypot(bx - ax, by - ay);
    const [sx, sy] = [-(by - ay) / long, (bx - ax) / long];
    for (let j = 0; j <= across; j++) {
      const off = wide * (j / across - 0.5);
      places.push(x + sx * off, y + sy * off, 0);
      depths.push(-land.high(x + sx * off, y + sy * off));
      if (i > 0 && j > 0) {
        const at = i * (across + 1) + j;
        faces.push(at - across - 2, at - across - 1, at, at - across - 2, at, at - 1);
      }
    }
  });
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  shape.setAttribute('depth', new BufferAttribute(new Float32Array(depths), 1));
  shape.setIndex(faces);
  const material = new ShaderMaterial({
    uniforms: air as Record<string, IUniform>,
    vertexShader: /* glsl */ `
      attribute float depth;
      varying vec3 vStage;
      varying float vDepth;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vStage = position;
        vDepth = depth;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vStage;
      varying float vDepth;
      #include <logdepthbuf_pars_fragment>
      ${AIR}
      ${CLOUDED}
      void main() {
        #include <logdepthbuf_fragment>
        vec3 gap = vStage - eye;
        float away = length(gap);
        vec3 way = gap / away;
        vec4 swell = grainAt(vec3(vStage.xy * 0.05 + breeze * vec2(0.004, 0.002), breeze * 0.012));
        vec4 ripples = grainAt(vec3(vStage.xy * 0.33 - breeze * vec2(0.02, 0.014), breeze * 0.05));
        vec2 lean = swell.yz * 0.0022 + ripples.yz * 0.0046 * exp(-away / 90.0) * smoothstep(-0.3, 0.3, swell.x + 0.1);
        vec3 normal = normalize(vec3(-lean, 1.0));
        vec3 back = reflect(way, normal);
        back.z = abs(back.z);
        vec3 shown = cloudedSky(back, 0.0);
        // The far shore, with trees of different heights on it.
        float shore = 0.05 + 0.05 * grainAt(vec3(atan(back.y, back.x) * 1.1, 0.2, 0.4)).x + 0.03 * grainAt(vec3(atan(back.y, back.x) * 4.7, 0.7, 0.1)).x;
        shown = mix(throughAir(vec3(0.02, 0.03, 0.012), vStage + back * 260.0), shown, smoothstep(shore - 0.03, shore + 0.03, back.z));
        float bounce = 0.02 + 0.98 * pow(1.0 - max(dot(-way, normal), 0.0), 5.0);
        vec3 bed = mix(vec3(0.11, 0.075, 0.04), vec3(0.028, 0.033, 0.02), 1.0 - exp(-1.7 * max(vDepth, 0.0))) * (sunlight * max(sunWay.z, 0.0) + zenith) * 0.32;
        vec3 light = mix(bed, shown, bounce);
        light += sunlight * 5.0 * bounce * pow(max(dot(back, sunWay), 0.0), 700.0);
        float edge = smoothstep(-0.015, 0.09, vDepth);
        gl_FragColor = vec4(developed(throughAir(light, vStage)), edge);
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
  const mesh = new Mesh(shape, material);
  mesh.renderOrder = 1;
  return mesh;
}
