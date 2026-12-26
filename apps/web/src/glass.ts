import { CanvasTexture, LinearMipmapLinearFilter, Mesh, PlaneGeometry, ShaderMaterial, type Vector2 } from 'three';
import { LIGHT_ON_TOP } from './glows';

const SIZE = 1024;

/**
 * A window pane that something has hit, drawn once: a crushed spot, long cracks that run outwards and bend, and short
 * ones that go round. In red is what glints, in green the dark edge next to it, and in blue the milky, crushed glass.
 */
export function drawCrack(random: () => number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const paint = canvas.getContext('2d')!;
  paint.fillStyle = '#000';
  paint.fillRect(0, 0, SIZE, SIZE);
  // Colours add up, so that each is drawn without touching the others.
  paint.globalCompositeOperation = 'lighter';
  paint.lineCap = 'round';
  const middle = SIZE / 2;
  type Spot = readonly [number, number];
  const stroke = ([x, y]: Spot, [u, v]: Spot, width: number, strength: number) => {
    // A crack is a slanted face inside the glass. Which bits of it catch the light changes all the time.
    const glint = strength * (0.18 + 0.82 * random() ** 2.2);
    const [aside, down] = [0.55 * width + 0.6, 0.4 * width + 0.5];
    for (const [colour, right, low, wide] of [[`rgb(${255 * glint},0,0)`, 0, 0, width], [`rgb(0,${210 * strength},0)`, aside, down, width * 1.3], [`rgb(0,0,${46 * strength})`, 0, 0, width * 5]] as const) {
      paint.strokeStyle = colour;
      paint.lineWidth = wide;
      paint.beginPath();
      paint.moveTo(x + right, y + low);
      paint.lineTo(u + right, v + low);
      paint.stroke();
    }
  };
  const at = (angle: number, away: number): Spot => [middle + Math.cos(angle) * away, middle + Math.sin(angle) * away];

  const run = (from: Spot, heading: number, length: number, width: number, forks: number) => {
    let [spot, way, gone] = [from, heading, 0];
    const bend = 0.0016 * (random() - 0.5);
    while (gone < length) {
      const step = 5 + 9 * random();
      way += bend * step + 0.16 * (random() - 0.5) ** 3 * 8 * 0.5;
      const next: Spot = [spot[0] + Math.cos(way) * step, spot[1] + Math.sin(way) * step];
      const left = 1 - gone / length;
      stroke(spot, next, width * (0.35 + 0.65 * left), 0.35 + 0.65 * Math.min(1, 2.5 * left));
      if (forks > 0 && random() < 0.035) run(next, way + (random() < 0.5 ? -1 : 1) * (0.25 + 0.5 * random()), (length - gone) * (0.25 + 0.5 * random()), width * 0.6, forks - 1);
      [spot, gone] = [next, gone + step];
    }
  };
  // A few go far. Most stay short.
  const rays = 25;
  for (let i = 0; i < rays; i++) {
    const angle = ((i + 0.8 * random()) / rays) * 2 * Math.PI;
    const length = random() < 0.3 ? 250 + 215 * random() : 50 + 130 * random() ** 1.5;
    run(at(angle, 7 + 8 * random()), angle, length, length > 200 ? 1.9 : 1.2, 2);
  }
  // Pieces of rings between them, closest together near the middle.
  for (let ring = 0; ring < 9; ring++) {
    const away = 20 + 11 * ring + 1.7 * ring * ring;
    for (let start = 0; start < 2 * Math.PI; ) {
      const length = 0.15 + 0.6 * random();
      if (random() < 0.62 - 0.05 * ring) {
        let spot = at(start, away);
        let out = away;
        for (let angle = start; angle < start + length; angle += 7 / away) {
          out += 1.6 * (random() - 0.5);
          const next = at(angle, out);
          stroke(spot, next, 1.1, 0.75 - 0.05 * ring);
          spot = next;
        }
      }
      start += length + 0.1 * random();
    }
  }
  // The crushed spot, and the small chips around it.
  const milk = paint.createRadialGradient(middle, middle, 0, middle, middle, 74);
  for (const [stop, blue] of [[0, 235], [0.16, 190], [0.3, 88], [0.62, 26], [1, 0]] as const) milk.addColorStop(stop, `rgb(0,0,${blue})`);
  paint.fillStyle = milk;
  paint.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 420; i++) {
    const [x, y] = at(2 * Math.PI * random(), 46 * random() ** 1.7);
    const size = 1 + 5 * random() ** 2;
    paint.fillStyle = random() < 0.5 ? `rgb(${Math.round(210 * random())},0,40)` : `rgb(0,${Math.round(170 * random())},0)`;
    paint.beginPath();
    for (let corner = 0; corner < 3; corner++) {
      const turn = 2 * Math.PI * ((corner + 0.6 * random()) / 3);
      paint.lineTo(x + size * Math.cos(turn), y + size * Math.sin(turn));
    }
    paint.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 2;
  return texture;
}

/** A crack on the window. It mends from its ends inwards, as `left` goes from 1 to 0. */
export function buildCrack(crack: CanvasTexture, at: Vector2, reach: number, turn: number): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({
    ...LIGHT_ON_TOP,
    depthTest: false,
    uniforms: { crack: { value: crack }, left: { value: 1 }, bright: { value: 1 } },
    vertexShader: 'varying vec2 place; void main() { place = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D crack;
      uniform float left, bright;
      varying vec2 place;
      void main() {
        vec3 drawn = texture2D(crack, place).rgb;
        float away = 2.0 * length(place - 0.5);
        float still = smoothstep(0.0, 0.12, left * 1.12 - away);
        vec3 light = vec3(0.86, 0.94, 1.0) * (0.95 * drawn.r + 0.34 * drawn.b) * bright;
        float hides = min(1.0, 0.75 * drawn.r + 0.62 * drawn.g + 0.42 * drawn.b);
        gl_FragColor = vec4(light, hides) * still;
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.position.set(at.x, at.y, 0);
  mesh.rotation.z = turn;
  mesh.scale.set(turn % 0.2 > 0.1 ? reach : -reach, reach, 1);
  return mesh;
}
