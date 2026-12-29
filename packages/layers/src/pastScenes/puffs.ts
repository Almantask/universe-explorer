import { BufferAttribute, DataTexture, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, RGBAFormat, ShaderMaterial, DynamicDrawUsage, type IUniform, type Vector3 } from 'three';
import { AIR } from './air';
import { chance, rough, smooth } from './chance';
import { ACROSS, NORTH, SOUTH } from './rock';

/** Pictures of four balls of cloud: which way each part of them faces, and how thick they are. */
function puffSheet(size = 256): DataTexture {
  const bytes = new Uint8Array(4 * (2 * size) ** 2);
  const random = chance(77);
  for (let tile = 0; tile < 4; tile++) {
    // Small balls on a large one, more of them on top.
    const balls = Array.from({ length: 34 }, (_, i) => {
      const [turn, far] = [6.283 * random(), i === 0 ? 0 : 0.5 * Math.sqrt(random())];
      return { x: far * Math.cos(turn), y: 0.8 * far * Math.sin(turn) + 0.02, r: i === 0 ? 0.4 : (0.12 + 0.2 * random()) * (1.1 - far) };
    });
    const highs = new Float32Array(size * size);
    for (let j = 0, at = 0; j < size; j++) {
      for (let i = 0; i < size; i++, at++) {
        const [x, y] = [(2 * (i + 0.5)) / size - 1, (2 * (j + 0.5)) / size - 1];
        const [wx, wy] = [x + 0.16 * (rough(5 * x + 9 * tile, 5 * y + 3, 4) - 0.5), y + 0.16 * (rough(5 * x + 40, 5 * y + 7 * tile, 4) - 0.5)];
        let high = 0;
        for (const ball of balls) {
          const left = ball.r ** 2 - (wx - ball.x) ** 2 - (wy - ball.y) ** 2;
          if (left > 0) high = Math.max(high, Math.sqrt(left) + 0.12 * (1 - Math.hypot(ball.x, ball.y)));
        }
        highs[at] = high + (high > 0 ? 0.1 * (rough(13 * x + 5 * tile, 13 * y + 50, 5) - 0.5) : 0);
      }
    }
    const highAt = (i: number, j: number) => highs[Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))]!;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const step = 3;
        const [dx, dy] = [highAt(i + step, j) - highAt(i - step, j), highAt(i, j + step) - highAt(i, j - step)].map((d) => (d * size) / (4 * step)) as [number, number];
        const long = Math.hypot(dx, dy, 0.8);
        const [x, y] = [(2 * (i + 0.5)) / size - 1, (2 * (j + 0.5)) / size - 1];
        const thick = smooth(highAt(i, j), 0.02, 0.42) * smooth(1 - Math.hypot(x, y), 0.02, 0.3);
        const at = 4 * (((tile >> 1) * size + j) * 2 * size + (tile & 1) * size + i);
        bytes.set([127.5 - (127.5 * dx) / long, 127.5 - (127.5 * dy) / long, 255 * smooth(highAt(i, j), 0, 0.6), 255 * thick], at);
      }
    }
  }
  const sheet = new DataTexture(bytes, 2 * size, 2 * size, RGBAFormat);
  Object.assign(sheet, { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, needsUpdate: true });
  return sheet;
}

/** A ball of cloud, dust or snow in the air. */
export interface Puff {
  x: number;
  y: number;
  z: number;
  /** Metres from its middle to its edge, and how much flatter than wide it is. */
  size: number;
  flat: number;
  /** How it is turned, in radians, and which of the pictures it is, from 0 to 3. */
  roll: number;
  kind: number;
  /** From 0 to 1, how much of what is behind it hides. */
  thick: number;
  /** From 0 to 1: white like cloud, or brown like dust. */
  dust: number;
}

/** Many of them, drawn from the farthest to the nearest. */
export class Puffs {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly most: number;
  private readonly places: InstancedBufferAttribute;
  private readonly looks: InstancedBufferAttribute;
  private readonly far: { at: number; away: number }[] = [];

  /** `uniforms` are those of the air and of the ground. */
  constructor(most: number, uniforms: Record<string, IUniform>) {
    this.most = most;
    const shape = new InstancedBufferGeometry();
    shape.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    shape.setIndex([0, 1, 2, 0, 2, 3]);
    this.places = new InstancedBufferAttribute(new Float32Array(4 * most), 4).setUsage(DynamicDrawUsage);
    this.looks = new InstancedBufferAttribute(new Float32Array(4 * most), 4).setUsage(DynamicDrawUsage);
    shape.setAttribute('puff', this.places);
    shape.setAttribute('look', this.looks);
    const material = new ShaderMaterial({
      uniforms: { ...uniforms, sheet: { value: puffSheet() } },
      vertexShader: /* glsl */ `
        attribute vec4 puff;
        attribute vec4 look;
        uniform mat4 toStage;
        varying vec3 vStage;
        varying vec2 vPicture;
        varying vec2 vTurn;
        varying vec3 vLook;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          float kind = floor(look.x);
          float roll = fract(look.x) * 6.2831853;
          vTurn = vec2(cos(roll), sin(roll));
          vec2 turned = mat2(vTurn.x, vTurn.y, -vTurn.y, vTurn.x) * position.xy;
          vPicture = vec2(mod(kind, 2.0), floor(kind * 0.5)) * 0.5 + 0.25 + position.xy * 0.246;
          vLook = look.yzw;
          vec4 middle = modelViewMatrix * vec4(puff.xyz, 1.0);
          middle.xyz += vec3(turned.x, turned.y * look.w, 0.0) * puff.w;
          vStage = (toStage * middle).xyz;
          vLook.z = -middle.z / puff.w;
          gl_Position = projectionMatrix * middle;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D sheet;
        uniform highp sampler2D highs1;
        uniform mat4 toStage;
        varying vec3 vStage;
        varying vec2 vPicture;
        varying vec2 vTurn;
        varying vec3 vLook;
        #include <common>
        #include <logdepthbuf_pars_fragment>
        ${AIR.replace('uniform mat4 toStage;', '')}
        void main() {
          #include <logdepthbuf_fragment>
          vec4 found = texture2D(sheet, vPicture);
          float thick = found.a * vLook.x;
          // It wears thin where it touches the ground, and where one flies through it.
          vec2 high = textureLod(highs1, vec2(vStage.x / ${(1000 * ACROSS).toFixed(1)}, (vStage.y - ${(1000 * SOUTH).toFixed(1)}) / ${(1000 * (NORTH - SOUTH)).toFixed(1)}), 0.0).xy;
          float over = vStage.x > 0.0 ? vStage.z - high.x - high.y : 1e4;
          thick *= smoothstep(-40.0, mix(420.0, 120.0, vLook.y), over) * smoothstep(0.25, 1.6, vLook.z);
          if (thick < 0.004) discard;
          vec2 lean = mat2(vTurn.x, vTurn.y, -vTurn.y, vTurn.x) * (found.xy * 2.0 - 1.0);
          vec3 normal = normalize(mat3(toStage) * vec3(lean, sqrt(max(0.05, 1.0 - dot(lean, lean)))));
          float near = max(dot(normalize(vStage - eye), sunWay), 0.0);
          float lit = smoothstep(-0.55, 0.95, dot(normal, sunWay) + 0.35 * normal.z);
          vec3 shade = 0.6 * mix(horizon, zenith, 0.72) + 0.1 * below;
          vec3 bright = 0.33 * sunlight * (1.0 + 1.4 * pow(near, 6.0) * (1.0 - found.b)) + 0.42 * horizon;
          vec3 light = mix(shade, bright, lit * mix(0.72, 1.0, found.b));
          light *= mix(vec3(1.0), vec3(0.52, 0.42, 0.32), vLook.y);
          gl_FragColor = vec4(developed(throughAir(light, vStage)), thick);
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new Mesh(shape, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  show(all: readonly Puff[], eye: Vector3): void {
    const { far, places, looks, mesh, most } = this;
    far.length = 0;
    all.forEach(({ x, y, z, thick }, at) => {
      if (thick > 0.004) far.push({ at, away: (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2 });
    });
    far.sort((a, b) => b.away - a.away);
    // If there are too many, those farthest away are left out.
    const shown = far.slice(Math.max(0, far.length - most));
    shown.forEach(({ at }, i) => {
      const { x, y, z, size, flat, roll, kind, thick, dust } = all[at]!;
      places.setXYZW(i, x, y, z, size);
      const turn = roll / (2 * Math.PI);
      looks.setXYZW(i, kind + Math.min(0.999, turn - Math.floor(turn)), thick, dust, flat);
    });
    mesh.geometry.instanceCount = shown.length;
    mesh.visible = shown.length > 0;
    places.needsUpdate = looks.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.material.uniforms.sheet!.value.dispose();
  }
}
