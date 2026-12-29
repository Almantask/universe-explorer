import { AdditiveBlending, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, PointLight, Points, ShaderMaterial, Vector3, type IUniform } from 'three';
import { AIR, inAir, UNEVEN, type AirUniforms } from './air';
import { chance, mix, smooth } from './chance';
import { Shape, trunk } from './plants';

/** Sparks that somebody makes by poking: when, in seconds of the step, and how many. */
export interface Poke {
  when: number;
  many: number;
}

const QUAD = () => {
  const shape = new InstancedBufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  return shape;
};

/** How high its flames are, in metres, and how far they reach to each side. */
const [HIGH, WIDE] = [1.15, 0.5];

/** Flames that a ray is followed through, with a look at the fire at each step. */
function flames(air: AirUniforms, at: Vector3, big: { value: number }, sparing: boolean): Mesh {
  const steps = sparing ? 18 : 40;
  const material = new ShaderMaterial({
    uniforms: { ...(air as Record<string, IUniform>), fire: { value: at }, big },
    vertexShader: /* glsl */ `
      uniform vec3 fire;
      uniform vec3 eye;
      uniform float big;
      varying vec3 vStage;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec3 middle = fire + vec3(0.0, 0.0, ${(0.5 * HIGH).toFixed(3)} * big);
        vec3 gap = middle - eye;
        vec3 side = normalize(vec3(-gap.y, gap.x, 1e-5));
        vec3 up = normalize(cross(side, -gap));
        vStage = middle + big * (side * position.x * ${(1.5 * WIDE).toFixed(3)} + up * position.y * ${(0.72 * HIGH).toFixed(3)} * sign(up.z));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vStage, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 fire;
      uniform float big;
      varying vec3 vStage;
      ${AIR}
      #include <logdepthbuf_pars_fragment>
      /** How much flame there is at a place, and how hot it is there. */
      vec2 burning(vec3 p) {
        float h = p.z / ${HIGH.toFixed(3)};
        if (h < 0.0 || h > 1.0) return vec2(0.0);
        float time = breeze * 0.62;
        // It leans and winds more, the higher it gets.
        vec4 slow = grainAt(vec3(p.xy * 0.3, p.z * 0.24 - time * 0.42));
        vec2 at = p.xy + slow.yz * 0.0085 * (0.15 + h) + slow.xw * vec2(0.1, 0.0) * h;
        float r = length(at);
        vec4 torn = grainAt(vec3(at * 0.95, p.z * 0.34 - time));
        float fine = grainAt(vec3(at * 2.4 + 0.3, p.z * 0.8 - time * 1.9)).x;
        float thin = 0.3 * pow(max(0.0, 1.0 - h), 0.72) * smoothstep(-0.12, 0.16, h) + 0.02;
        float d = 1.0 - r / thin + (1.25 * torn.x + 0.5 * fine) * (0.4 + 1.5 * h);
        return vec2(smoothstep(0.02, 0.42, d) * smoothstep(1.0, 0.75, h) * smoothstep(0.5, 0.4, length(p.xy)), d + 0.75 * (1.0 - h) - 0.35);
      }
      void main() {
        #include <logdepthbuf_fragment>
        vec3 way = normalize(vStage - eye);
        vec3 from = (eye - fire) / big;
        // Between which distances the ray is inside the cylinder that the flames stay in.
        float a = dot(way.xy, way.xy);
        float b = dot(from.xy, way.xy);
        float c = dot(from.xy, from.xy) - ${(WIDE * WIDE).toFixed(4)};
        float root = b * b - a * c;
        if (root <= 0.0) discard;
        root = sqrt(root);
        float near = max(0.0, (-b - root) / a);
        float far = (-b + root) / a;
        vec2 slab = vec2(-from.z, ${HIGH.toFixed(3)} - from.z) / (abs(way.z) < 1e-4 ? 1e-4 : way.z);
        near = max(near, min(slab.x, slab.y));
        far = min(far, max(slab.x, slab.y));
        if (far <= near) discard;
        float each = (far - near) / ${steps}.0;
        float along = near + each * (0.25 + 0.5 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))));
        vec3 glow = vec3(0.0);
        float thick = 0.0;
        for (int i = 0; i < ${steps}; i++) {
          vec3 p = from + way * along;
          vec2 is = burning(p);
          if (is.x > 0.0) {
            float hot = clamp(is.y, 0.0, 1.3);
            vec3 colour = mix(vec3(1.0, 0.13, 0.012), vec3(1.0, 0.36, 0.06), smoothstep(0.0, 0.45, hot));
            colour = mix(colour, vec3(1.0, 0.68, 0.26), smoothstep(0.4, 1.0, hot));
            // Right above the wood it burns blue, and hardly shines.
            float foot = smoothstep(0.1, 0.0, p.z);
            colour = mix(colour, vec3(0.12, 0.16, 0.5), 0.8 * foot);
            glow += colour * is.x * (0.35 + 1.5 * hot * hot) * (1.0 - 0.75 * foot) * each * exp(-0.8 * thick);
            thick += is.x * each * 2.2;
          }
          along += each;
        }
        // Where many flames lie behind each other it would be nothing but white.
        gl_FragColor = vec4(developed(glow * 8.5 / (1.0 + 0.75 * glow.r)), clamp(1.0 - exp(-1.1 * thick), 0.0, 1.0));
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  const shape = QUAD();
  shape.instanceCount = 1;
  const mesh = new Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Sparks that rise, swing about, and go out. Some always, and more when somebody pokes the fire. */
function sparks(air: AirUniforms, at: Vector3, big: { value: number }, now: { value: number }, pokes: readonly Poke[], count: number): Points {
  const random = chance(17);
  const own: number[] = [];
  const starts: number[] = [];
  const add = (start: number) => {
    own.push(random(), random(), random(), random());
    starts.push(start);
  };
  for (let i = 0; i < count; i++) add(-1);
  for (const { when, many } of pokes) for (let i = 0; i < many; i++) add(when + 0.5 * random() ** 2);
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(3 * starts.length), 3));
  shape.setAttribute('own', new BufferAttribute(new Float32Array(own), 4));
  shape.setAttribute('start', new BufferAttribute(new Float32Array(starts), 1));
  const material = new ShaderMaterial({
    uniforms: { ...(air as Record<string, IUniform>), fire: { value: at }, big, now },
    vertexShader: /* glsl */ `
      attribute vec4 own;
      attribute float start;
      uniform vec3 fire;
      uniform float big;
      uniform float now;
      uniform float breeze;
      uniform float exposure;
      uniform vec3 eye;
      uniform vec2 screen;
      varying vec3 vGlow;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        // Every fourth one gets far up into the night.
        float high = step(0.72, own.w);
        float lasts = mix(1.3 + 2.0 * own.x, 5.0 + 5.0 * own.x, high);
        float round = breeze / lasts + 7.0 * own.y;
        float age = start < 0.0 ? fract(round) * lasts : now - start;
        float each = start < 0.0 ? floor(round) : 0.0;
        vec4 now4 = fract(own * 1.7 + vec4(0.618, 0.755, 0.57, 0.325) * each);
        float t = clamp(age / lasts, 0.0, 1.0);
        float turn = 6.283 * now4.x;
        float fast = mix(1.0 + 0.9 * now4.y, 1.5 + 0.8 * now4.y, high) * (start < 0.0 ? 1.0 : 1.35);
        vec3 p = fire + vec3(0.17 * sqrt(now4.z) * vec2(cos(turn), sin(turn)), 0.12) * big;
        p.z += fast * age * (1.0 - 0.22 * t);
        float swing = 0.05 + 0.16 * age;
        p.xy += swing * vec2(sin(1.9 * age + 9.0 * now4.y) + 0.5 * sin(4.3 * age + 20.0 * now4.z), cos(1.6 * age + 14.0 * now4.w) + 0.5 * sin(3.7 * age + 5.0 * now4.x));
        p.x += 0.045 * age * age;
        float lives = step(0.0, age) * step(age, lasts) * smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.55, t);
        float glint = 0.7 + 0.3 * sin(17.0 * age + 40.0 * now4.x);
        float away = max(0.15, length(p - eye));
        // Larger than they are, or none of them would be seen, but then as much less bright.
        float wide = 1.5 * screen.y * mix(0.0045, 0.0085, now4.y) / away;
        float drawn = clamp(wide, 1.6, 0.02 * screen.y);
        vGlow = mix(vec3(1.0, 0.2, 0.025), vec3(1.0, 0.55, 0.16), smoothstep(0.75, 0.1, t)) * lives * glint * min(1.0, wide / drawn * 1.6) * 2.4 * exposure;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        #include <logdepthbuf_vertex>
        gl_PointSize = lives > 0.0 ? drawn * 2.0 : 0.0;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vGlow;
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float off = 2.0 * length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vGlow * (smoothstep(0.42, 0.18, off) + 0.22 * pow(max(0.0, 1.0 - off), 2.0)), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points = new Points(shape, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return points;
}

/** Thin smoke that goes up and drifts off, from a fire as large as that of a camp or `big` times that. */
export function smoke(air: AirUniforms, at: Vector3, sparing: boolean, big = 1): Mesh {
  const count = sparing ? 16 : 34;
  const shape = QUAD();
  shape.setAttribute('own', new InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i / count), 1));
  shape.instanceCount = count;
  const material = new ShaderMaterial({
    uniforms: { ...(air as Record<string, IUniform>), fire: { value: at } },
    vertexShader: /* glsl */ `
      attribute float own;
      uniform vec3 fire;
      uniform vec3 eye;
      uniform float breeze;
      varying vec2 vFlat;
      varying vec3 vStage;
      varying vec2 vIs;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        float t = fract(own + breeze / 38.0);
        float up = 0.9 + 46.0 * pow(t, 1.25);
        vec3 middle = fire + vec3(17.0 * t * t + 0.5 * sin(9.0 * t + 0.21 * breeze) * t * 2.0, 6.0 * t * t + 0.7 * sin(13.0 * t - 0.17 * breeze) * t * 2.0, up);
        float size = 0.28 + 5.2 * pow(t, 1.1);
        vec3 gap = middle - eye;
        vec3 side = normalize(vec3(-gap.y, gap.x, 1e-5));
        vec3 rise = normalize(cross(side, -gap));
        vec3 stage = middle + size * (side * position.x + rise * sign(rise.z) * position.y * 1.35);
        ${big === 1 ? '' : `stage = fire + ${big.toFixed(3)} * (stage - fire);`}
        vFlat = position.xy;
        vStage = stage;
        vIs = vec2(t, smoothstep(0.0, 0.05, t) * pow(1.0 - t, 1.6) * smoothstep(0.7 * size, 2.2 * size, length(gap)));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(stage, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vFlat;
      varying vec3 vStage;
      varying vec2 vIs;
      uniform vec3 fire;
      ${AIR}
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float off = dot(vFlat, vFlat);
        if (off > 1.0) discard;
        vec3 p = ${big === 1 ? 'vStage - fire' : `(vStage - fire) / ${big.toFixed(3)}`};
        float grown = 0.4 + 5.0 * vIs.x;
        float torn = grainAt(vec3(p.xy, p.z - 1.1 * breeze) * 0.16 / grown + vIs.x).x + 0.6 * grainAt(vec3(p.xy, p.z - 1.2 * breeze) * 0.5 / grown).x;
        float much = 0.2 * vIs.y * smoothstep(1.0, 0.1, off + 1.1 * torn) * (0.75 + torn);
        vec3 way = normalize(vStage - eye);
        float near = max(dot(way, sunWay), 0.0);
        vec3 lit = 0.55 * mix(horizon, zenith, 0.4) + sunlight * (0.07 + 0.3 * pow(near, 6.0)) * smoothstep(-0.05, 0.05, sunWay.z) + vec3(1.0, 0.36, 0.1) * 0.55 * exp(-p.z / 1.1);
        gl_FragColor = vec4(developed(throughAir(lit, vStage)), clamp(much, 0.0, 1.0));
      }`,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
  });
  const mesh = new Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** Wood that has burnt for a while: black, grey with ash, and glowing where it is hot. */
const embers = (air: AirUniforms, at: Vector3, bed: boolean) =>
  inAir(new MeshStandardMaterial({ roughness: 1 }), air, {
    uniforms: { fire: { value: at } },
    fragmentTop: `uniform vec3 fire;${UNEVEN}`,
    colour: /* glsl */ `
      vec3 from = vStage - fire;
      float off = length(from.xy);
      vec4 broad = grainAt(vStage * vec3(0.9, 0.9, 2.0));
      vec4 cracks = grainAt(vStage * vec3(3.3, 3.3, 5.0));
      vec4 fine = grainAt(vStage * 11.0);
      float burnt = 1.0 - smoothstep(0.2, ${bed ? '0.6' : '0.5'}, off + 0.2 * broad.x);
      vec3 whole = mix(vec3(0.12, 0.075, 0.045), vec3(0.23, 0.16, 0.1), clamp(0.5 + cracks.x + 0.6 * fine.x, 0.0, 1.0));
      vec3 coal = mix(vec3(0.012), vec3(0.3, 0.28, 0.26), smoothstep(0.05, 0.5, broad.x + 0.8 * fine.x + 0.25 * cracks.x));
      // Right beside the flames the light would be blinding, so they are darker than they are.
      diffuseColor.rgb = mix(whole, coal, burnt) * mix(0.1, 0.6, smoothstep(0.2, 0.75, off));
      // Air comes and goes, and so does the glow.
      float breathes = 0.7 + 0.45 * grainAt(vec3(vStage.xy * 0.7, breeze * 0.05)).x + 0.2 * sin(breeze * 1.7 + 6.0 * broad.x);
      float hot = smoothstep(0.1, -0.22, cracks.x + 0.3 * fine.x + ${bed ? '0.02' : '0.22'}) * (1.0 - smoothstep(0.1, ${bed ? '0.4' : '0.34'}, off + 0.16 * broad.x));
      totalEmissiveRadiance += mix(vec3(1.0, 0.09, 0.008), vec3(1.0, 0.42, 0.08), hot * breathes) * hot * hot * breathes * 5.5;`,
    normal: 'normal = uneven(normal, broad.yzw * 0.02 + cracks.yzw * 0.045 + fine.yzw * 0.03);',
  });

/** A fire on the ground, with its flames, sparks and smoke, and the light that it throws around. */
export class Fire {
  readonly group = new Group();
  readonly light = new PointLight(0xffffff, 1, 0, 2);
  private readonly at: Vector3;
  private readonly big = { value: 1 };
  private readonly now = { value: 0 };

  constructor(air: AirUniforms, at: Vector3, pokes: readonly Poke[], sparing: boolean) {
    this.at = at;
    const { group, light, big, now } = this;
    light.color.setRGB(1, 0.42, 0.12);
    light.castShadow = true;
    light.shadow.mapSize.setScalar(sparing ? 512 : 1024);
    light.shadow.camera.near = 0.1;
    light.shadow.camera.far = 16;
    light.shadow.radius = 3;
    light.shadow.bias = -0.004;
    light.shadow.normalBias = 0.012;
    const logs = new Shape();
    const random = chance(3);
    for (let i = 0; i < 7; i++) {
      const turn = (6.283 * (i + 0.5 * random())) / 7;
      const [long, thick] = [0.42 + 0.26 * random(), 0.032 + 0.018 * random()];
      const line = Array.from({ length: 8 }, (_, k) => {
        const t = k / 7;
        const off = mix(0.03, long, t);
        const bent = 0.035 * Math.sin(3 * t + i);
        return { at: [at.x + off * Math.cos(turn) - bent * Math.sin(turn), at.y + off * Math.sin(turn) + bent * Math.cos(turn), at.z + mix(0.17 + 0.05 * random(), 0.045, smooth(t, 0, 0.9))] as const, thick: thick * (0.72 + 0.35 * t + 0.1 * random()) };
      });
      trunk(logs, line, 10);
      // The end is cut off.
      const last = line[7]!;
      trunk(logs, [last, { ...last, thick: 0.001 }], 10);
    }
    const [wood, bed] = [new Mesh(logs.geometry(), embers(air, at, false)), new Mesh(heap(at), embers(air, at, true))];
    wood.receiveShadow = bed.receiveShadow = false;
    group.add(light, bed, wood, flames(air, at, big, sparing), sparks(air, at, big, now, pokes, sparing ? 60 : 130), smoke(air, at, sparing));
  }

  /** `strong` is how much it burns, and `seconds` how long the step has gone on. Everything else goes by itself. */
  update(strong: number, seconds: number, breeze: number): void {
    const { light, at, big, now } = this;
    now.value = seconds;
    big.value = 0.72 + 0.34 * strong;
    const wave = (fast: number, own: number) => Math.sin(fast * breeze + own + 1.3 * Math.sin(0.37 * fast * breeze + 2 * own));
    const flicker = 1 + 0.07 * wave(9.1, 0.3) + 0.06 * wave(5.3, 1.9) + 0.045 * wave(15.7, 4.1);
    light.intensity = 13.5 * strong * flicker;
    light.position.set(at.x + 0.025 * wave(6.1, 2.2), at.y + 0.025 * wave(7.3, 0.7), at.z + 0.6 + 0.05 * wave(4.7, 3.1));
  }
}

/** Ash and coals in a low heap. */
function heap(at: Vector3): BufferGeometry {
  const [rings, sectors] = [14, 40];
  const places: number[] = [];
  const faces: number[] = [];
  for (let ring = 0; ring <= rings; ring++) {
    for (let k = 0; k < sectors; k++) {
      const [off, turn] = [(0.52 * ring) / rings, (6.283 * k) / sectors];
      const lumps = 0.02 * Math.sin(23 * off + 5 * turn) * Math.sin(3 * turn + 31 * off);
      places.push(at.x + off * Math.cos(turn), at.y + off * Math.sin(turn), at.z + 0.075 * smooth(off, 0.5, 0.08) + lumps * smooth(off, 0.46, 0.2) - 0.012);
      if (ring === rings) continue;
      const [a, b] = [ring * sectors + k, ring * sectors + ((k + 1) % sectors)];
      faces.push(a, a + sectors, b, b, a + sectors, b + sectors);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}
