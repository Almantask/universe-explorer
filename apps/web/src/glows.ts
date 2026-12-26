import { Color, CustomBlending, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3, type IUniform } from 'three';

/** Colours come multiplied by how much they hide, which lets light be added on top of the page, and smoke be laid over it. */
export const LIGHT_ON_TOP = { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

const NOISE = /* glsl */ `
  float grain(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec4 corners = fract(sin(vec4(dot(cell, vec2(12.99, 78.23)), dot(cell + vec2(1.0, 0.0), vec2(12.99, 78.23)), dot(cell + vec2(0.0, 1.0), vec2(12.99, 78.23)), dot(cell + 1.0, vec2(12.99, 78.23)))) * 4375.85);
    return mix(mix(corners.x, corners.y, f.x), mix(corners.z, corners.w, f.x), f.y);
  }
  float wisps(vec2 p) { return 0.55 * grain(p) + 0.3 * grain(p * 2.3 + 7.0) + 0.15 * grain(p * 5.1 + 3.0); }`;

/** What each soft thing in the sky looks like. The numbers are what the shader goes by. */
export const GLOW = { ball: 0, burning: 1, gasTail: 2, dustTail: 3, coma: 4, dust: 5 } as const;

/** Tails, smoke and soft lights that always face the camera, in one go. */
export class Glows {
  readonly mesh: Mesh;
  /** The width of a pixel at a distance of 1, below which nothing gets any thinner, only fainter. */
  readonly pixel: IUniform<number> = { value: 0.002 };
  private readonly time: IUniform<number> = { value: 0 };
  private readonly geometry = new InstancedBufferGeometry();
  private readonly parts: InstancedBufferAttribute[];
  private readonly most: number;
  private readonly paint = new Color();
  private count = 0;

  constructor(most: number) {
    this.most = most;
    const quad = new PlaneGeometry(1, 1);
    this.geometry.index = quad.index;
    this.geometry.setAttribute('position', quad.getAttribute('position'));
    this.parts = ['head', 'tail', 'tint', 'style'].map((name) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(4 * most), 4);
      this.geometry.setAttribute(name, attribute);
      return attribute;
    });
    const material = new ShaderMaterial({
      ...LIGHT_ON_TOP,
      uniforms: { pixel: this.pixel, time: this.time },
      vertexShader: /* glsl */ `
        attribute vec4 head, tail, tint, style;
        uniform float pixel;
        varying vec2 at;
        flat varying vec4 light, kind;
        flat varying float thin;
        void main() {
          // The camera is at the origin, so the view and the world are the same.
          kind = style;
          light = tint;
          float around = position.x + 0.5;
          bool round = style.x < 0.5 || style.x > 3.5;
          vec3 there;
          thin = 1.0;
          if (round) {
            float s = sin(style.z), c = cos(style.z);
            there = head.xyz + vec3(mat2(c, s, -s, c) * position.xy * 2.0 * head.w, 0.0);
            at = position.xy * 2.0;
          } else {
            vec3 middle = mix(head.xyz, tail.xyz, around);
            vec3 side = normalize(cross(tail.xyz - head.xyz, head.xyz) + vec3(1e-7, 0.0, 0.0));
            float wide = mix(head.w, tail.w, around);
            float least = 1.1 * pixel * max(0.01, -middle.z);
            thin = clamp(wide / least, 0.4, 1.0);
            // Dust falls behind, so its tail bends.
            float bend = style.x > 2.5 ? around * around * style.w : 0.0;
            there = middle + side * (position.y * 2.0 * max(wide, least) + bend);
            at = vec2(around, position.y * 2.0);
          }
          gl_Position = projectionMatrix * vec4(there, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float time;
        varying vec2 at;
        flat varying vec4 light, kind;
        flat varying float thin;
        ${NOISE}
        void main() {
          float seed = kind.y * 91.7;
          vec3 colour = vec3(0.0);
          float hides = 0.0;
          float away = length(at);
          if (kind.x < 0.5) {
            // A small bright middle in a wide faint glow, as lenses and eyes see it.
            float glow = exp(-70.0 * away * away) + 0.1 / (1.0 + 60.0 * away * away) * (1.0 - smoothstep(0.2, 1.0, away));
            colour = light.rgb * light.a * glow;
          } else if (kind.x < 1.5) {
            // White hot at first. The air it goes through glows on behind it, uneven, and cools.
            float x = at.x;
            float uneven = 0.55 + 0.9 * grain(vec2(x * 26.0 - time * 9.0, seed)) * grain(vec2(x * 7.0 - time * 3.0, seed + 5.0)) + 0.2 * grain(vec2(x * 90.0 - time * 24.0, seed));
            float edge = (wisps(vec2(x * 16.0 - time * 5.0, at.y * 1.6 + seed)) - 0.5) * 0.7 * x;
            float y = at.y + edge;
            float core = exp(-34.0 * y * y / (0.25 + x)) * pow(1.0 - x, 3.2);
            float glow = exp(-6.0 * y * y) * pow(1.0 - x, 2.1) * 0.34;
            vec3 warm = mix(vec3(1.0, 0.72, 0.4), vec3(0.75, 0.2, 0.06), smoothstep(0.05, 0.6, x));
            colour = (vec3(1.0, 0.93, 0.82) * core * 3.4 + mix(warm, light.rgb, 0.55 * (1.0 - smoothstep(0.02, 0.45, x))) * glow * 1.7) * uneven * light.a;
            colour *= (1.0 - smoothstep(0.75, 1.0, abs(at.y)));
          } else if (kind.x < 2.5) {
            // Blown straight away from the Sun, in thin rays.
            float x = at.x;
            float rays = 0.35 + 1.1 * pow(grain(vec2(at.y * 7.0 + seed, x * 1.2 - time * 0.12)), 2.0) + 0.5 * grain(vec2(at.y * 23.0 + seed, x * 2.0));
            colour = light.rgb * light.a * rays * exp(-3.4 * at.y * at.y) * (1.0 - smoothstep(0.6, 1.0, abs(at.y))) * pow(1.0 - x, 1.7) * smoothstep(0.0, 0.05, x) * 0.5;
          } else if (kind.x < 3.5) {
            float x = at.x;
            float y = at.y;
            float soft = 0.8 + 0.4 * wisps(vec2(x * 3.0 + seed, y * 2.0 + 0.5 * x));
            colour = light.rgb * light.a * soft * exp(-3.8 * y * y) * (1.0 - smoothstep(0.55, 1.0, abs(y))) * pow(1.0 - x, 1.9) * smoothstep(0.0, 0.08, x) * 0.42;
          } else if (kind.x < 4.5) {
            // Gas around the ice, with jets on the side of the Sun.
            float turn = atan(at.y, at.x);
            float jets = 0.75 + 0.7 * pow(grain(vec2(turn * 2.2 + seed, away * 2.5 - time * 0.25)), 2.0);
            colour = light.rgb * light.a * jets * (0.055 / (away + 0.045) - 0.052) * (1.0 - smoothstep(0.45, 1.0, away));
          } else {
            // Dust that spreads and thins out. It hides what is behind it.
            float puff = smoothstep(0.25, 0.75, wisps(at * 2.1 + seed) + 0.55 * (1.0 - away) - 0.12) * (1.0 - smoothstep(0.35, 1.0, away));
            hides = puff * light.a;
            colour = light.rgb * hides * (0.65 + 0.6 * wisps(at * 4.0 + seed + 3.0));
          }
          colour *= thin;
          // As film does it, so that what is very bright turns white instead of flat.
          colour = 1.0 - exp(-colour * 1.35);
          gl_FragColor = vec4(colour, max(hides * thin, 0.5 * max(colour.r, max(colour.g, colour.b))));
        }`,
    });
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  begin(seconds: number): void {
    this.count = 0;
    // Small enough to stay exact on every phone.
    this.time.value = (this.time.value + seconds) % 600;
  }

  trail(kind: number, head: Vector3, tail: Vector3, [from, to]: readonly [number, number], colour: string | Color, strength: number, look = 0, bend = 0): void {
    this.add(kind, head, tail, from, to, colour, strength, look, 0, bend);
  }

  round(kind: number, at: Vector3, radius: number, colour: string | Color, strength: number, look = 0, turn = 0): void {
    this.add(kind, at, at, radius, radius, colour, strength, look, turn, 0);
  }

  end(): void {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) for (const part of this.parts) part.needsUpdate = true;
  }

  private add(kind: number, head: Vector3, tail: Vector3, from: number, to: number, colour: string | Color, strength: number, look: number, turn: number, bend: number): void {
    if (this.count === this.most) return;
    const [heads, tails, tints, styles] = this.parts as [InstancedBufferAttribute, InstancedBufferAttribute, InstancedBufferAttribute, InstancedBufferAttribute];
    const { r, g, b } = this.paint.set(colour);
    const i = this.count++;
    heads.setXYZW(i, head.x, head.y, head.z, from);
    tails.setXYZW(i, tail.x, tail.y, tail.z, to);
    tints.setXYZW(i, r, g, b, strength);
    styles.setXYZW(i, kind, look, turn, bend);
  }
}

/** Seconds until the last spark has gone out. */
export const SPARK_SECONDS = 1.5;
const SPARKS = 420;

/** Glowing splinters of a hit. The graphics chip moves them all by itself. */
export class Sparks {
  readonly mesh: Mesh;
  private readonly uniforms: Record<'age' | 'start' | 'push' | 'tint' | 'seed' | 'pixel', IUniform>;

  constructor(pixel: IUniform<number>, random: () => number) {
    const geometry = new InstancedBufferGeometry();
    const quad = new PlaneGeometry(1, 1);
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    // Many slow ones and a few fast ones, as when metal is ground.
    geometry.setAttribute('spark', new InstancedBufferAttribute(Float32Array.from({ length: 4 * SPARKS }, () => random()), 4));
    geometry.instanceCount = SPARKS;
    this.uniforms = { age: { value: 9 }, start: { value: new Vector3() }, push: { value: new Vector3() }, tint: { value: new Color() }, seed: { value: 0 }, pixel };
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        ...LIGHT_ON_TOP,
        uniforms: this.uniforms,
        vertexShader: /* glsl */ `
          attribute vec4 spark;
          uniform float age, seed, pixel;
          uniform vec3 start, push;
          varying vec2 at;
          flat varying vec2 state;
          vec3 placeAt(vec3 way, float speed, float t) { return start + (way * speed + push) * (1.0 - exp(-2.2 * t)) / 2.2; }
          void main() {
            vec4 r = fract(spark + vec4(0.0, seed, seed * 1.7, seed * 2.3));
            float turn = 6.2832 * r.x, up = 2.0 * r.y - 1.0;
            vec3 way = vec3(sqrt(1.0 - up * up) * vec2(cos(turn), sin(turn)), up);
            // Off the window, not through it.
            way.z = -abs(way.z) * 0.55 + 0.1;
            float speed = 0.05 + 1.6 * r.z * r.z * r.z * r.z + 0.4 * r.w * r.x;
            float life = 0.25 + ${(SPARK_SECONDS - 0.25).toFixed(2)} * r.w * r.w;
            vec3 head = placeAt(way, speed, age), tail = placeAt(way, speed, max(0.0, age - 0.011 - 0.02 * r.x));
            vec3 side = normalize(cross(tail - head, head) + vec3(1e-6, 0.0, 0.0));
            float around = position.x + 0.5;
            vec3 middle = mix(head, tail, around);
            float least = 0.75 * pixel * max(0.02, -middle.z);
            float wide = 0.00048 * (0.4 + 1.6 * r.y * r.y);
            state = vec2(age / life, min(1.0, wide / least));
            at = vec2(around, position.y * 2.0);
            gl_Position = age < life && middle.z < -0.03 ? projectionMatrix * vec4(middle + side * position.y * 2.0 * max(wide, least), 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 tint;
          varying vec2 at;
          flat varying vec2 state;
          void main() {
            // It cools from white over yellow to a dull red.
            float hot = 1.0 - state.x;
            vec3 colour = tint * vec3(1.0, 0.25 + 0.75 * hot * hot, 0.05 + 0.9 * hot * hot * hot) * (0.7 + 5.0 * hot * hot);
            colour *= (1.0 - at.y * at.y) * (1.0 - at.x) * state.y * (1.0 - smoothstep(0.75, 1.0, state.x));
            colour = 1.0 - exp(-colour * 1.6);
            gl_FragColor = vec4(colour, 0.6 * colour.r);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }

  strike(start: Vector3, push: Vector3, colour: Color, seed: number): void {
    const { uniforms } = this;
    uniforms.age!.value = 0;
    uniforms.start!.value.copy(start);
    uniforms.push!.value.copy(push);
    uniforms.tint!.value.copy(colour);
    uniforms.seed!.value = seed;
    this.mesh.visible = true;
  }

  update(seconds: number): void {
    this.uniforms.age!.value += seconds;
    this.mesh.visible = this.uniforms.age!.value < SPARK_SECONDS;
  }

  stop(): void {
    this.uniforms.age!.value = SPARK_SECONDS;
    this.mesh.visible = false;
  }
}
