import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Points, ShaderMaterial, SphereGeometry, type IUniform } from 'three';
import { WATER } from './air';
import { chance } from './chance';

/** Waves that go over the sea: which way, how long and how high they are, in metres. */
const WAVES = [[0.94, 0.34, 21, 0.24], [0.72, -0.69, 12.7, 0.14], [0.99, -0.1, 7.6, 0.075], [0.45, 0.89, 4.7, 0.04], [0.83, 0.56, 2.9, 0.02]] as const;
const turnsOf = (long: number) => (2 * Math.PI) / long;
/** Long waves are faster. */
const paceOf = (long: number) => Math.sqrt(9.81 * turnsOf(long));

/** How much higher than a flat sea the water is at a place, after so many seconds. */
export const swell = (x: number, y: number, seconds: number): number =>
  WAVES.reduce((sum, [east, north, long, high]) => sum + high * Math.sin(turnsOf(long) * (east * x + north * y) - paceOf(long) * seconds), 0);

/** What is above the sea: a bright day with a few small clouds, and the waves. */
const ABOVE = /* glsl */ `
  uniform vec3 highSun;
  /** How high the water is, and how it leans. */
  vec3 waves(vec2 at, float fine) {
    vec3 sum = vec3(0.0);
    float turn;
    // Rows of waves are bent, and come in groups. Not right above the floor, where the page itself has to know how high they are.
    float out_ = smoothstep(40.0, 260.0, length(at));
    vec2 bent = vec2(sin(0.017 * at.y + 0.011 * at.x + 1.0) + 0.6 * sin(0.041 * at.y - 0.019 * at.x), sin(0.021 * at.x - 0.008 * at.y + 2.0) + 0.6 * sin(0.037 * at.x + 0.023 * at.y));
    float high = 1.0 + out_ * 0.32 * (sin(0.033 * at.x + 0.6 * bent.y) + sin(0.027 * at.y - 0.012 * at.x + 0.7 * bent.x));
    at += out_ * 13.0 * bent;
    ${WAVES.map(([east, north, long, high]) => `turn = ${turnsOf(long).toFixed(5)} * dot(at, vec2(${east.toFixed(3)}, ${north.toFixed(3)})) - ${paceOf(long).toFixed(5)} * breeze;
    sum += ${high.toFixed(4)} * smoothstep(${(0.26 * long).toFixed(2)}, ${(0.05 * long).toFixed(2)}, fine) * vec3(sin(turn), ${(turnsOf(long) * east).toFixed(5)} * cos(turn), ${(turnsOf(long) * north).toFixed(5)} * cos(turn));`).join('\n    ')}
    return high * sum;
  }
  vec3 daySky(vec3 way) {
    float up = max(way.z, 0.0);
    vec3 sky = mix(vec3(0.62, 0.78, 0.95), vec3(0.09, 0.24, 0.62), 1.0 - exp(-3.2 * up));
    float near = max(dot(way, highSun), 0.0);
    sky += vec3(1.0, 0.92, 0.78) * (0.12 * pow(near, 6.0) + 0.4 * pow(near, 60.0));
    if (way.z > 0.02) {
      vec2 at = way.xy / (way.z + 0.08);
      float puff = grainAt(vec3(at * 0.045, 0.3)).x + 0.5 * grainAt(vec3(at * 0.13, 0.6)).x + 0.25 * grainAt(vec3(at * 0.34, 0.9)).x;
      sky = mix(sky, vec3(1.0, 0.99, 0.97), 0.85 * smoothstep(0.32, 0.8, puff) * smoothstep(0.02, 0.22, way.z));
    }
    return sky;
  }
`;

/** All that is far away: blue water around whoever is in it, and the sky for whoever is not. */
export function seaDome(uniforms: Record<string, IUniform>): Mesh<SphereGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWay;
      void main() {
        vWay = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWay;
      uniform float under;
      ${WATER}
      ${ABOVE}
      void main() {
        vec3 way = normalize(vWay);
        vec3 seen;
        if (under > 0.5) seen = openSky(way);
        else {
          seen = daySky(way);
          seen += vec3(1.0, 0.93, 0.8) * 30.0 * smoothstep(0.99985, 0.9999, dot(way, highSun));
        }
        gl_FragColor = vec4(developed(seen), 1.0);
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

/** The surface of the sea, from above and from below. */
export function seaSurface(uniforms: Record<string, IUniform>, sparing: boolean): Mesh<BufferGeometry, ShaderMaterial> {
  const [rings, sectors] = sparing ? [70, 72] : [140, 150];
  const places = new Float32Array(3 * (rings + 1) * sectors);
  const faces: number[] = [];
  for (let ring = 0, i = 0; ring <= rings; ring++) {
    // From half a metre to the horizon.
    const away = 0.4 * (Math.exp((10.6 * ring) / rings) - 1);
    for (let sector = 0; sector < sectors; sector++, i++) {
      const turn = (2 * Math.PI * (sector + 0.5 * (ring % 2))) / sectors;
      places.set([away * Math.cos(turn), away * Math.sin(turn), away / sectors * 6.3], 3 * i);
      if (ring === rings) continue;
      const next = ring * sectors + ((sector + 1) % sectors);
      faces.push(i, i + sectors, next, next, i + sectors, next + sectors);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(places, 3));
  shape.setIndex(faces);
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vStage;
      uniform float breeze;
      uniform float top;
      uniform vec3 eye;
      uniform highp sampler3D grains;
      vec4 grainAt(vec3 at) { return texture(grains, at); }
      ${ABOVE}
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        // It comes along with whoever looks, and the waves do not.
        vStage = vec3(position.xy + eye.xy, top);
        float away = length(position.xy);
        vStage.z += waves(vStage.xy, position.z).x - away * away / 1.28e7;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vStage, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vStage;
      uniform float under;
      #include <logdepthbuf_pars_fragment>
      ${WATER}
      ${ABOVE}
      void main() {
        #include <logdepthbuf_fragment>
        vec3 gap = vStage - eye;
        float away = length(gap);
        vec3 way = gap / away;
        float each = fwidth(vStage.x) + fwidth(vStage.y);
        vec2 lean = waves(vStage.xy, 0.5 * each).yz;
        vec4 a = grainAt(vec3(vStage.xy * 0.041 + breeze * vec2(0.011, 0.004), breeze * 0.02));
        vec4 b = grainAt(vec3(vStage.xy * 0.13 - breeze * vec2(0.006, 0.017), breeze * 0.05));
        vec4 c = grainAt(vec3(vStage.xy * 0.47 + breeze * vec2(0.02, 0.013), breeze * 0.11));
        lean += 0.0052 * a.yz * exp(-each * 0.8) + 0.0062 * b.yz * exp(-each * 2.4) + 0.0045 * c.yz * exp(-each * 9.0);
        // Waves that are too small to be seen one by one still make far water rough.
        lean *= 1.0 / (1.0 + 0.25 * each);
        vec3 normal = normalize(vec3(-lean, 1.0));
        vec3 seen;
        if (under > 0.5) {
          vec3 out_ = refract(way, -normal, 1.333);
          vec3 back = reflect(way, -normal);
          // From below, the whole sky is in one round window, and around it the sea is a mirror.
          vec3 deep = openSky(back);
          float slant = max(dot(way, normal), 0.0);
          if (dot(out_, out_) > 0.0) {
            float mirror = 0.02 + 0.98 * pow(1.0 - max(dot(out_, normal), 0.0), 5.0);
            vec3 sky = daySky(out_) * 1.5 + vec3(1.0, 0.94, 0.82) * (5.0 * pow(max(dot(out_, highSun), 0.0), 220.0) + 46.0 * pow(max(dot(out_, highSun), 0.0), 2600.0));
            seen = mix(sky * vec3(0.72, 0.98, 1.0), deep, mirror);
          } else seen = deep;
          seen = throughAir(seen, vStage);
        } else {
          vec3 back = reflect(way, normal);
          back.z = abs(back.z);
          float mirror = 0.02 + 0.98 * pow(1.0 - max(dot(-way, normal), 0.0), 5.0);
          mirror *= mix(1.0, 0.62, smoothstep(60.0, 2000.0, away));
          // Light that has been in the water comes back turquoise, the more the thinner the wave is.
          vec3 deep = vec3(0.006, 0.062, 0.115) + vec3(0.01, 0.13, 0.14) * smoothstep(-0.25, 0.6, vStage.z - top + 0.35 * a.x) + vec3(0.02, 0.13, 0.12) * pow(max(dot(way, -normalize(vec3(-highSun.xy, highSun.z))), 0.0), 3.0);
          seen = mix(deep, daySky(back), mirror);
          seen += vec3(1.0, 0.92, 0.78) * 26.0 * mirror * pow(max(dot(back, highSun), 0.0), 420.0);
          float foam = smoothstep(0.55, 0.9, b.x + 0.5 * c.x + 0.9 * (vStage.z - top)) * exp(-away / 500.0);
          seen = mix(seen, vec3(0.85, 0.93, 0.96), 0.4 * foam);
          seen = mix(daySky(normalize(vec3(way.xy, 0.012))), seen, exp(-away / 9000.0));
        }
        gl_FragColor = vec4(developed(seen), 1.0);
      }`,
    side: DoubleSide,
  });
  const mesh = new Mesh(shape, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** Shafts of light that hang down from the waves, and come and go with them. */
export function shafts(uniforms: Record<string, IUniform>, count: number, reach = 26): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const random = chance(31);
  const shape = new InstancedBufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(Array.from({ length: 9 }, (_, i) => [-1, i / 8, 0, 1, i / 8, 0]).flat()), 3));
  shape.setIndex(Array.from({ length: 8 }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
  shape.setAttribute('one', new InstancedBufferAttribute(Float32Array.from({ length: 4 * count }, random), 4));
  shape.instanceCount = count;
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 one;
      varying vec2 vOff;
      varying float vBright;
      uniform vec3 eye;
      uniform vec3 sunWay;
      uniform float top;
      uniform float breeze;
      uniform highp sampler3D grains;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        float side = ${(2 * reach).toFixed(1)};
        vec2 drift = breeze * vec2(0.09, 0.03);
        // Where it comes in. The same ones go around in a square that comes along with whoever looks.
        vec2 about = eye.xy + sunWay.xy / sunWay.z * (top - eye.z);
        vec2 off = fract(one.xy + (drift - about) / side) - 0.5;
        vec3 from = vec3(about + off * side, top);
        float reach = (top - 1.0) / sunWay.z;
        vec3 at = from - sunWay * position.y * reach;
        vec3 gap = at - eye;
        vec3 across = normalize(cross(sunWay, gap));
        float wide = mix(0.1, 0.85, one.z * one.z) * (1.0 + 0.5 * position.y);
        at += across * position.x * wide;
        // As bright as the waves just there have it.
        float wave = texture(grains, vec3(from.xy * 0.021, breeze * 0.017 + one.w)).x * 2.0 - 1.0;
        float flicker = 0.75 + 0.25 * sin(breeze * (0.7 + one.w) + 40.0 * one.z);
        float apart = length(gap - sunWay * dot(gap, sunWay));
        vBright = smoothstep(-0.18, 0.55, wave) * flicker * smoothstep(0.5, 2.6, apart) * smoothstep(0.5, 0.33, length(off)) * exp(-0.045 * length(gap)) * mix(1.0, 0.45, one.z);
        vOff = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vOff;
      varying float vBright;
      uniform vec3 sunlight;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float edge = 1.0 - vOff.x * vOff.x;
        float much = vBright * edge * edge * smoothstep(0.0, 0.03, vOff.y) * pow(1.0 - vOff.y, 1.6);
        gl_FragColor = vec4(sunlight * vec3(0.4, 0.85, 0.95) * much * 0.1, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const mesh = new Mesh(shape, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return mesh;
}

/** Flakes and tiny animals that sink and drift around whoever looks. */
export function snowfall(uniforms: Record<string, IUniform>, count: number, reach = 5): Points<BufferGeometry, ShaderMaterial> {
  const random = chance(9);
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(Float32Array.from({ length: 3 * count }, random), 3));
  shape.setAttribute('one', new BufferAttribute(Float32Array.from({ length: 2 * count }, random), 2));
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec2 one;
      varying float vBright;
      varying float vSoft;
      uniform float breeze;
      uniform vec3 eye;
      uniform vec3 sunWay;
      uniform vec2 screen;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        // Fine ones close by, larger ones farther out: each keeps to a box of its own.
        float side = ${(2 * reach).toFixed(1)} * mix(0.16, 1.0, one.x);
        vec3 drift = breeze * vec3(0.03, 0.012, -0.012 - 0.02 * one.y) + 0.02 * vec3(sin(breeze * 0.7 + 40.0 * one.y), cos(breeze * 0.6 + 30.0 * one.y), sin(breeze * 0.9 + 20.0 * one.y));
        vec3 at = eye + side * (fract(position + (drift - eye) / side) - 0.5);
        vec3 gap = at - eye;
        float away = length(gap);
        float size = (0.0009 + 0.0016 * one.y * one.y) * mix(0.35, 1.0, one.x);
        float towards = max(dot(gap / away, sunWay), 0.0);
        vec4 middle = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * middle;
        #include <logdepthbuf_vertex>
        float wide = size * projectionMatrix[1][1] * screen.y / max(-middle.z, 0.01);
        // What is too small for a pixel is as much fainter.
        vBright = (0.16 + 0.9 * pow(towards, 4.0)) * min(1.0, wide * wide / 2.0) * smoothstep(0.5, 0.3, abs(gap.z) / side) * smoothstep(0.5, 0.35, length(gap.xy) / side) * smoothstep(0.02, 0.1, away / side);
        vSoft = smoothstep(4.0, 14.0, wide);
        gl_PointSize = clamp(wide, 1.4, 26.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vBright;
      varying float vSoft;
      uniform vec3 sunlight;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        float off = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(sunlight * vec3(0.75, 0.95, 1.0) * 0.4 * vBright * mix(1.0, 0.3, vSoft) * smoothstep(1.0, mix(0.4, 0.05, vSoft), off), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const points = new Points(shape, material);
  points.frustumCulled = false;
  points.renderOrder = 7;
  return points;
}
