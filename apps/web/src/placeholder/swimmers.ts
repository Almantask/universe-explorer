import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, type Texture } from 'three';
import { OPENING_SLOPE } from '@universe/layers';
import { seededRandom } from './clouds';

/** How many algae are in the picture that they come from. */
const ALGAE_DRAWN = 5;
/** Micrometres across one of the squares in it. */
const SQUARE = 14.8;
/** From where the body of an alga ends to the tips of its two tails, in micrometres. */
const TAILS = 9;
const ALGAE = 7;
const BACTERIA = 26;
/** Micrometres: how far from the middle there still are any, and how far algae stay away from the one that is there. */
const FIELD = 62;
const CLEAR = 17;

interface Swimmer {
  alga: boolean;
  x: number;
  y: number;
  /** Which way it swims, in radians, and how fast, in micrometres a second. */
  way: number;
  speed: number;
  look: number;
  /** Seconds until it turns, how much it still has to turn, and what makes it differ from others. */
  turns: number;
  toTurn: number;
  phase: number;
}

/**
 * Algae and bacteria that swim in the rain water, as fast as they really do. An alga like this one pulls itself along with two
 * tails, about a hundred micrometres in a second, and rolls around itself twice in that time. Bacteria do about 25, and
 * tumble once in a while to go another way. Half of them only drift.
 */
export class Swimmers {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly all: Swimmer[];
  private readonly random = seededRandom(5);
  private readonly places: InstancedBufferAttribute;
  private readonly forms: InstancedBufferAttribute;
  private time = 0;

  constructor(depth: number) {
    const { random } = this;
    this.all = Array.from({ length: ALGAE + BACTERIA }, (_, i): Swimmer => {
      const alga = i < ALGAE;
      const [angle, away] = [random() * 2 * Math.PI, alga ? 26 + 30 * random() : 58 * Math.sqrt(random())];
      // One of the algae rests.
      const speed = alga ? (i === 0 ? 0 : 60 + 60 * random()) : i % 2 ? 18 + 14 * random() : 0;
      return { alga, x: Math.cos(angle) * away, y: Math.sin(angle) * away, way: random() * 2 * Math.PI, speed, look: i % ALGAE_DRAWN, turns: 2 * random(), toTurn: 0, phase: random() * 2 * Math.PI };
    });
    const plane = new PlaneGeometry(2, 2, 6, 6);
    const geometry = new InstancedBufferGeometry();
    geometry.index = plane.index;
    geometry.setAttribute('position', plane.getAttribute('position'));
    [this.places, this.forms] = ['place', 'form'].map((name) => {
      const attribute = new InstancedBufferAttribute(new Float32Array(this.all.length * 4), 4);
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
      return attribute;
    }) as [InstancedBufferAttribute, InstancedBufferAttribute];
    geometry.instanceCount = this.all.length;
    this.mesh = new Mesh(geometry, swimmerMaterial(depth));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.write();
  }

  set picture(picture: Texture) {
    this.mesh.material.uniforms.picture!.value = picture;
  }

  /** `shown` from 0 to 1 is how clearly. Until its picture is there, nothing is. */
  show(shown: number, brightness: number): void {
    const { uniforms } = this.mesh.material;
    uniforms.shown!.value = uniforms.picture!.value ? shown : 0;
    uniforms.brightness!.value = brightness;
    this.mesh.visible = uniforms.shown!.value > 0;
  }

  /** Lets them swim on for some seconds. */
  swim(seconds: number): void {
    if (seconds <= 0) return;
    // In steps short enough to turn in time.
    for (let left = Math.min(seconds, 1); left > 0; left -= 0.02) this.step(Math.min(left, 0.02));
    this.write();
  }

  private step(seconds: number): void {
    const { random } = this;
    this.time += seconds;
    for (const one of this.all) {
      const { alga } = one;
      if (one.speed === 0) {
        // What does not swim is still pushed around by the water, the smaller the more.
        const push = Math.sqrt(2 * (alga ? 0.05 : 0.4) * seconds) * 1.7;
        one.x += push * (random() - random());
        one.y += push * (random() - random());
        one.way += (alga ? 0.03 : 1.2) * Math.sqrt(seconds) * (random() - random());
        continue;
      }
      if ((one.turns -= seconds) < 0) {
        // Algae turn sharply every few seconds, and bacteria about every second.
        one.turns = alga ? 1.5 + 5 * random() : 0.4 + 1.2 * random();
        one.toTurn = (random() - 0.5) * (alga ? 2.6 : 4.5);
      }
      const away = Math.hypot(one.x, one.y);
      const outward = Math.cos(one.way) * one.x + Math.sin(one.way) * one.y;
      if (alga && away < CLEAR + 12 && outward < 0) {
        // Around the one in the middle, on the side it is on already.
        one.toTurn += 9 * seconds * Math.sign(Math.cos(one.way) * one.y - Math.sin(one.way) * one.x || 1);
      }
      const turned = one.toTurn * Math.min(1, 7 * seconds);
      one.way += turned + (alga ? 0 : 0.5 * Math.sqrt(seconds) * (random() - random()));
      one.toTurn -= turned;
      // Rolling around itself makes the way of an alga a screw.
      const heading = this.heading(one);
      one.x += Math.cos(heading) * one.speed * seconds;
      one.y += Math.sin(heading) * one.speed * seconds;
      if (away > FIELD && outward > 0) {
        // Out of sight. Another one comes in on the other side.
        one.x *= -0.99;
        one.y *= -0.99;
        one.way += (random() - 0.5) * 0.8;
      }
    }
  }

  private heading({ alga, way, phase }: Swimmer): number {
    return alga ? way + 0.32 * Math.sin(2 * Math.PI * 1.8 * this.time + phase) : way;
  }

  private write(): void {
    this.all.forEach((one, i) => {
      this.places.setXYZW(i, one.x, one.y, this.heading(one), one.alga ? SQUARE / 2 + TAILS : 1.5);
      // Tails only show in what swims. They beat about fifty times a second, too fast to follow.
      this.forms.setXYZW(i, one.alga ? one.look : -1, one.speed > 0 ? 1 : 0, one.alga ? 0.75 + 0.25 * Math.cos(2 * Math.PI * 1.8 * this.time + one.phase) : 0.3 + 0.7 * ((one.phase * 7.3) % 1), 0);
    });
    this.places.needsUpdate = this.forms.needsUpdate = true;
  }
}

function swimmerMaterial(depth: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { picture: { value: null }, shown: { value: 0 }, brightness: { value: 1 }, depth: { value: depth } },
    vertexShader: /* glsl */ `
      attribute vec4 place;
      attribute vec4 form;
      uniform float depth;
      varying vec2 vAt;
      varying vec2 vPlace;
      flat varying vec3 vForm;
      void main() {
        vForm = form.xyz;
        vAt = position.xy * place.w;
        vec2 along = vec2(cos(place.z), sin(place.z));
        vPlace = place.xy + along * vAt.x + vec2(-along.y, along.x) * vAt.y;
        // On the walls of the opening, as the picture around it.
        gl_Position = projectionMatrix * modelViewMatrix * vec4(vPlace, min(${OPENING_SLOPE.toFixed(6)} * length(vPlace), depth), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D picture;
      uniform float shown;
      uniform float brightness;
      varying vec2 vAt;
      varying vec2 vPlace;
      flat varying vec3 vForm;
      void main() {
        vec4 color;
        if (vForm.x >= 0.0) {
          vec2 at = vAt / ${SQUARE.toFixed(1)} + 0.5;
          color = vec4(0.0);
          if (all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)))) color = textureLod(picture, vec2((at.x + vForm.x) / ${ALGAE_DRAWN.toFixed(1)}, at.y), clamp(log2(max(length(fwidth(vAt)) * ${(160 / SQUARE).toFixed(2)}, 1.0)), 0.0, 5.0));
          color.rgb *= vForm.z * 1.15;
          if (vForm.y > 0.0) {
            // Two tails that reach out to the front and beat back to the sides. All that one sees of them is a blur in the shape of
            // their strokes, a little stronger where they turn around.
            vec2 from = vec2(vAt.x - 4.3, abs(vAt.y) - 0.5);
            float far = length(from) / 8.6;
            float turn = atan(from.y, from.x);
            // The tips stay behind a little, so the fan is bent.
            float share = (turn - 0.28 - 0.35 * far) / 1.75;
            float fan = smoothstep(-0.06, 0.05, share) * (1.0 - smoothstep(0.95, 1.06, share)) * (1.0 - smoothstep(0.72, 1.0, far)) * smoothstep(0.0, 0.12, far);
            float edges = exp(-pow(share / 0.05, 2.0)) + exp(-pow((share - 0.98) / 0.06, 2.0));
            float tails = fan * (0.11 + 0.16 * edges);
            float seen = tails * (1.0 - color.a);
            color = vec4(color.rgb * color.a + vec3(0.62, 0.74, 0.55) * seen, color.a + seen);
            color.rgb /= max(color.a, 1e-3);
          }
        } else {
          // A rod 0.8 micrometres thick and 1.9 long.
          float gap = length(vec2(max(abs(vAt.x) - 0.55, 0.0), vAt.y)) / 0.4;
          float edge = max(fwidth(gap), 0.02);
          // The deeper it is, the more water is in front of it.
          color = vec4(mix(vec3(0.15, 0.24, 0.23), mix(vec3(0.72, 0.73, 0.56), vec3(0.42, 0.45, 0.33), gap * gap), vForm.z), 1.0 - smoothstep(1.0 - edge, 1.0 + edge, gap));
        }
        color.a *= shown * (1.0 - smoothstep(48.0, 58.0, length(vPlace)));
        if (color.a < 0.004) discard;
        gl_FragColor = vec4(color.rgb * brightness, color.a);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
}
