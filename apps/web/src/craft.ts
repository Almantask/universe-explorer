import {
  BackSide,
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildAlien, skinMaterial, type Alien, type AlienParts, type Lamps } from './alien';
import { LIGHT_ON_TOP } from './glows';
import type { Daylight } from './rocks';
import { CELLS, FOIL, HULL_LOOK, HULL_SHAPE, type Darkroom } from './surfaces';

/** Things that somebody has built: satellites, old rockets, balloons, and what the aliens come in. */

type Spot = readonly [number, number, number];
const AT: Spot = [0, 0, 0];

/** Collects parts by what they are made of, so that each material is drawn in one go. */
class Workshop<Name extends string> {
  private readonly parts = new Map<Name, BufferGeometry[]>();

  add(name: Name, geometry: BufferGeometry, [x, y, z]: Spot = AT, [a, b, c]: Spot = AT, [u, v, w]: Spot = [1, 1, 1]): this {
    const placed = new Mesh(geometry);
    placed.position.set(x, y, z);
    placed.rotation.set(a, b, c);
    placed.scale.set(u, v, w);
    placed.updateMatrix();
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.applyMatrix4(placed.matrix);
    this.parts.set(name, [...(this.parts.get(name) ?? []), flat]);
    return this;
  }

  build(materials: Record<Name, Material>): Group {
    const group = new Group();
    for (const [name, parts] of this.parts) group.add(new Mesh(mergeGeometries(parts), materials[name]));
    return group;
  }
}

const turned = (points: readonly (readonly [number, number])[], around: number): LatheGeometry => {
  const outline = points.map(([x, y]) => new Vector2(x, y));
  const lathe = new LatheGeometry(outline, around);
  // Patterns are as long as the outline is, however unevenly its points are spread.
  const far = outline.reduce<number[]>((sum, point, i) => [...sum, i === 0 ? 0 : sum[i - 1]! + point.distanceTo(outline[i - 1]!)], []);
  const uv = lathe.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, far[i % outline.length]! / far[far.length - 1]!);
  return lathe;
};

/** Makes the straight pieces of an outline follow a smooth curve through the same points. */
const eased = (points: readonly (readonly [number, number])[], count: number) => new CatmullRomCurve3(points.map(([x, y]) => new Vector3(x, y, 0)), false, 'centripetal').getPoints(count).map(({ x, y }) => [Math.max(0, x), y] as const);

export interface Craft {
  satellite: Group;
  stage: Group;
  balloon: Group;
  /** Torn off by a hit. */
  scrap: Mesh;
  latex: Mesh;
}

/** Prepares everything that people have left up there. */
export function* buildCraft(room: Darkroom): Generator<void, Craft> {
  const foilShape = room.tile(FOIL, 256);
  const cells = room.tile(CELLS, 256, 512);
  yield;
  const [plates, wear] = hullTiles(room);
  yield;
  const metal = (color: string, roughness: number, metalness: number, more: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) => new MeshStandardMaterial({ color, roughness, metalness, ...more });
  const materials = {
    foil: metal('#e0a63c', 0.24, 1, { normalMap: foilShape, normalScale: new Vector2(1.25, 1.25) }),
    silver: metal('#c9ccd0', 0.22, 1, { normalMap: foilShape }),
    cells: metal('#ffffff', 0.16, 0.25, { map: cells, envMapIntensity: 1.6 }),
    white: metal('#d8d6d0', 0.62, 0.05, { map: wear, normalMap: plates, normalScale: new Vector2(0.5, 0.5) }),
    dark: metal('#1c1d20', 0.55, 0.6, { side: DoubleSide }),
    burnt: metal('#5d534b', 0.5, 0.85, { side: DoubleSide, map: wear }),
  };

  const satellite = new Workshop<keyof typeof materials>();
  satellite.add('foil', new BoxGeometry(0.34, 0.44, 0.34, 2, 2, 2)).add('silver', new BoxGeometry(0.352, 0.1, 0.352), [0, 0.1, 0]).add('dark', new BoxGeometry(0.22, 0.24, 0.012), [0, -0.06, 0.172]);
  for (const side of [-1, 1]) {
    satellite.add('dark', new CylinderGeometry(0.011, 0.011, 0.2, 8), [side * 0.25, 0, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 3; i++) {
      const x = side * (0.45 + 0.222 * i);
      satellite.add('cells', new PlaneGeometry(0.212, 0.42), [x, 0, 0.0055]).add('white', new BoxGeometry(0.214, 0.424, 0.009), [x, 0, 0]);
      satellite.add('dark', new BoxGeometry(0.01, 0.43, 0.018), [x - side * 0.111, 0, 0]);
    }
  }
  const dish = (across: number) => turned(Array.from({ length: 10 }, (_, i) => [(across * i) / 9, 0.34 * across * (i / 9) ** 2] as const), 40);
  satellite.add('white', dish(0.17), [0, 0.27, 0.05], [0.5, 0, 0]);
  (materials.white as MeshStandardMaterial).side = DoubleSide;
  satellite.add('dark', new CylinderGeometry(0.014, 0.022, 0.05, 12), [0, 0.375, 0.108], [0.5, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const turn = (i / 3) * 2 * Math.PI;
    satellite.add('dark', new CylinderGeometry(0.0035, 0.0035, 0.17, 5), [0.062 * Math.cos(turn), 0.325 + 0.03 * Math.sin(turn), 0.08 + 0.05 * Math.sin(turn)], [0.5 - 0.55 * Math.sin(turn), 0, 0.55 * Math.cos(turn)]);
  }
  satellite.add('silver', new CylinderGeometry(0.045, 0.06, 0.09, 20), [0.07, -0.26, 0.06]).add('dark', new CylinderGeometry(0.025, 0.05, 0.075, 20, 1, true), [-0.06, -0.255, -0.05]);
  satellite.add('dark', new CylinderGeometry(0.004, 0.004, 0.42, 5), [-0.13, -0.4, 0.12], [0.2, 0, 0.1]).add('dark', new CylinderGeometry(0.004, 0.004, 0.3, 5), [0.14, 0.34, -0.12], [-0.3, 0, -0.2]);

  const stage = new Workshop<keyof typeof materials>();
  stage.add('white', turned([[0.285, -0.6], [0.285, 0.42], [0.285, 0.6]], 48));
  stage.add('dark', turned([[0.288, 0.44], [0.288, 0.62], [0.27, 0.62], [0.27, 0.5], [0, 0.55]], 48)).add('burnt', turned([[0.287, -0.42], [0.287, -0.62], [0.12, -0.66], [0, -0.66]], 48));
  for (const y of [-0.41, 0.05, 0.43]) stage.add('silver', new TorusGeometry(0.287, 0.006, 6, 56), [0, y, 0], [Math.PI / 2, 0, 0]);
  stage.add('burnt', turned(eased([[0.045, -0.68], [0.06, -0.74], [0.115, -0.84], [0.17, -0.98], [0.2, -1.1]], 16), 40)).add('silver', new CylinderGeometry(0.06, 0.05, 0.1, 18), [0, -0.68, 0]);
  for (const side of [-1, 1]) stage.add('white', new BoxGeometry(0.035, 0.95, 0.03), [side * 0.29, -0.05, 0]).add('dark', new CylinderGeometry(0.024, 0.024, 0.2, 10), [0.13 * side, -0.72, 0.1], [0.4, 0, 0]);
  yield;

  const latexMaterial = balloonSkin();
  const balloon = new Group();
  const outline = eased([[0, 1.05], [0.42, 0.98], [0.82, 0.62], [0.98, 0.1], [0.86, -0.42], [0.55, -0.85], [0.24, -1.12], [0.075, -1.27], [0.06, -1.42], [0.075, -1.47]], 40);
  balloon.add(new Mesh(turned(outline, 56), latexMaterial));
  const below = new Workshop<'cloth' | 'cord' | 'box'>();
  below.add('cord', new CylinderGeometry(0.006, 0.006, 2.5, 5), [0, -2.7, 0]);
  // A folded parachute, and the box that measures the weather.
  below.add('cloth', turned(eased([[0.015, -2.0], [0.06, -2.12], [0.075, -2.5], [0.06, -2.72], [0.1, -2.86]], 14), 7)).add('box', new BoxGeometry(0.24, 0.3, 0.2, 1, 1, 1), [0, -4.08, 0]).add('cord', new CylinderGeometry(0.008, 0.008, 0.3, 5), [0.16, -4.02, 0], [0, 0, 1.1]);
  balloon.add(below.build({ cloth: metal('#a33a22', 0.9, 0, { side: DoubleSide }), cord: metal('#d8d4c8', 0.9, 0), box: metal('#e4e2db', 0.8, 0) }));

  const torn = new BoxGeometry(1.3, 0.8, 0.03, 5, 4, 1);
  const spots = torn.getAttribute('position');
  for (let i = 0; i < spots.count; i++) spots.setZ(i, spots.getZ(i) + 0.22 * Math.sin(3.1 * spots.getX(i) + 1) * Math.cos(4.3 * spots.getY(i)));
  torn.computeVertexNormals();
  return { satellite: satellite.build(materials), stage: stage.build(materials), balloon, scrap: new Mesh(torn, materials.burnt), latex: new Mesh(torn, latexMaterial) };
}

/** Thin rubber: light comes through it, and it is brightest where one looks along it. */
function balloonSkin(): ShaderMaterial {
  return new ShaderMaterial({
    ...LIGHT_ON_TOP,
    uniforms: balloonLight,
    vertexShader: /* glsl */ `
      varying vec3 facing, seen;
      void main() {
        facing = normalize(mat3(modelMatrix) * normal);
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        seen = at.xyz;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sun, sunColour, sky;
      varying vec3 facing, seen;
      void main() {
        vec3 eye = normalize(-seen), out_ = normalize(facing) * (gl_FrontFacing ? 1.0 : -1.0);
        float along = 1.0 - abs(dot(out_, eye));
        float lit = 0.5 + 0.5 * dot(out_, sun);
        float behind = pow(max(0.0, dot(-eye, sun)), 4.0);
        vec3 rubber = vec3(0.8, 0.765, 0.69);
        vec3 light = rubber * (sunColour * (0.13 * lit * lit + 0.1 * behind + 0.03) + sky * (0.5 + 0.34 * out_.y)) * (0.82 + 0.3 * along);
        float shine = pow(max(0.0, dot(out_, normalize(sun + eye))), 160.0);
        float hides = 0.62 + 0.36 * along * along;
        gl_FragColor = vec4(light * hides + sunColour * 0.16 * shine, hides);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
/** Filled in by whoever owns the light, as the material is made before it is known. */
const balloonLight = { sun: { value: new Vector3() }, sunColour: { value: new Color() }, sky: { value: new Color() } } as Pick<Daylight, 'sun' | 'sunColour' | 'sky'>;
export function shineOnBalloons({ sun, sunColour, sky }: Daylight): void {
  Object.assign(balloonLight, { sun, sunColour, sky });
}

const tiles = new WeakMap<Darkroom, [Texture, Texture]>();
const hullTiles = (room: Darkroom): [Texture, Texture] => {
  const made = tiles.get(room) ?? [room.tile(HULL_SHAPE, 1024, 512), room.tile(HULL_LOOK, 1024, 512)];
  tiles.set(room, made);
  return made;
};

/**
 * What shiny things reflect: black space, with a planet below that is brightest in the middle, or by day the sky and the
 * ground. Turned so that what is below here is where the planet is, it fits every place.
 */
export function buildSurroundings(gl: WebGLRenderer, day: boolean): Texture {
  const scene = new Scene();
  const all = new Mesh(
    new SphereGeometry(10, 48, 32),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: day
        ? /* glsl */ `varying vec3 way; void main() { float up = normalize(way).y; gl_FragColor = vec4(mix(mix(vec3(0.75, 0.85, 1.0), vec3(0.22, 0.42, 0.85), smoothstep(0.0, 0.7, up)), vec3(0.2, 0.22, 0.15), (1.0 - smoothstep(-0.05, 0.03, up))), 1.0); }`
        : /* glsl */ `
          varying vec3 way;
          void main() {
            vec3 to = normalize(way);
            float planet = smoothstep(0.52, 0.56, -to.y);
            // The stars and the milky way are faint, but keep metal from turning altogether black.
            float band = exp(-18.0 * pow(dot(to, normalize(vec3(0.5, 0.35, 0.8))), 2.0));
            gl_FragColor = vec4(vec3(0.011, 0.012, 0.015) + vec3(0.02, 0.019, 0.018) * band + vec3(0.62, 0.66, 0.74) * planet * (0.25 + 0.75 * smoothstep(0.5, 1.0, -to.y + 0.25 * to.x)), 1.0);
          }`,
    }),
  );
  scene.add(all);
  const generator = new PMREMGenerator(gl);
  const { texture } = generator.fromScene(scene, 0, 0.1, 100, { size: 128 });
  generator.dispose();
  all.geometry.dispose();
  all.material.dispose();
  return texture;
}

export interface Saucer {
  group: Group;
  alien: Alien;
  /** From 0 to 1, how brightly its drive glows. */
  drive: (strength: number) => void;
}

/** What each saucer is built from, once for all of them. */
export interface SaucerParts {
  hull: Group;
  glass: Mesh;
  alien: AlienParts;
  skin: MeshStandardMaterial;
  lamps: Lamps;
}

export function* buildSaucerParts(room: Darkroom, alien: AlienParts, light: Daylight, lamps: Lamps): Generator<void, SaucerParts> {
  const [plates, wear] = hullTiles(room);
  yield;
  const materials = {
    hull: new MeshStandardMaterial({ color: '#c3c5c7', metalness: 0.72, roughness: 0.66, map: wear, roughnessMap: wear, normalMap: plates, normalScale: new Vector2(0.8, 0.8), envMapIntensity: 1.5 }),
    under: new MeshStandardMaterial({ color: '#7a7d81', metalness: 0.72, roughness: 0.7, map: wear, normalMap: plates, normalScale: new Vector2(0.8, 0.8), envMapIntensity: 1.5 }),
    dark: new MeshStandardMaterial({ color: '#0b0c0e', metalness: 0.4, roughness: 0.55, side: DoubleSide }),
    lamp: new MeshBasicMaterial({ color: new Color('#cfe9ff').multiplyScalar(1.6) }),
    dim: new MeshBasicMaterial({ color: new Color('#5fb7c9').multiplyScalar(0.55) }),
  };
  const shop = new Workshop<keyof typeof materials>();
  // A flat dome over a sharp edge, with a groove round it in which light runs.
  shop.add('hull', turned([...eased([[1, 0.004], [0.93, 0.03], [0.78, 0.075], [0.6, 0.122], [0.46, 0.158], [0.4, 0.178]], 30), [0.385, 0.196], [0.362, 0.198], [0.352, 0.184]], 128));
  shop.add('hull', turned([[0.95, -0.017], [0.985, -0.012], [1, -0.002], [1, 0.004]], 128)).add('dark', turned([[0.9, -0.03], [0.95, -0.017]], 96));
  shop.add('lamp', turned([[0.912, -0.0285], [0.934, -0.0225]], 96));
  shop.add('under', turned([...eased([[0.3, -0.17], [0.42, -0.158], [0.6, -0.11], [0.78, -0.062], [0.9, -0.03]], 24)], 112)).add('dark', turned([[0, -0.1], [0.2, -0.1], [0.265, -0.13], [0.3, -0.17]], 72));
  // Its drive: rings in a hollow underneath.
  for (const [radius, thick] of [[0.21, 0.008], [0.14, 0.007], [0.07, 0.006]] as const) shop.add('lamp', new TorusGeometry(radius, thick, 8, 64), [0, -0.112, 0], [Math.PI / 2, 0, 0]);
  // Inside: a floor, a seat, and a desk whose lights fall on whoever sits there.
  shop.add('dark', turned([[0.352, 0.184], [0.34, 0.06], [0, 0.05]], 56)).add('dark', new CylinderGeometry(0.085, 0.1, 0.34, 22, 1, true, Math.PI / 2, Math.PI), [0, 0.2, -0.06]);
  shop.add('dark', new TubeGeometry(new CatmullRomCurve3([new Vector3(-0.27, 0.17, 0.02), new Vector3(-0.17, 0.165, 0.2), new Vector3(0, 0.16, 0.26), new Vector3(0.17, 0.165, 0.2), new Vector3(0.27, 0.17, 0.02)]), 40, 0.022, 10));
  for (let i = 0; i < 9; i++) shop.add('dim', new BoxGeometry(0.018, 0.003, 0.009), [0.032 * (i - 4), 0.185 - 0.0004 * (i - 4) ** 2, 0.245 - 0.0032 * (i - 4) ** 2], [0.35, 0, 0]);
  const hull = shop.build(materials);
  yield;
  const dome = eased([[0.352, 0.186], [0.348, 0.27], [0.312, 0.38], [0.23, 0.475], [0.11, 0.53], [0, 0.54]], 26);
  return { hull, glass: new Mesh(turned(dome, 72), canopyGlass(light)), alien, skin: skinMaterial(lamps), lamps };
}

export function buildSaucer({ hull, glass, alien: shapes, skin, lamps }: SaucerParts): Saucer {
  const group = new Group();
  const alien = buildAlien(shapes, skin, lamps);
  alien.group.scale.setScalar(0.215);
  alien.group.position.set(0, 0.385, 0.02);
  const pane = glass.clone();
  pane.renderOrder = 1;
  const own = hull.clone();
  group.add(own, alien.group, pane);
  // The lamps of each saucer glow by themselves.
  const lamp = own.children.map((part) => part as Mesh).find(({ material }) => material instanceof MeshBasicMaterial && material.color.g > 1)!;
  const lit = (lamp.material = (lamp.material as MeshBasicMaterial).clone());
  const full = lit.color.clone();
  return { group, alien, drive: (strength) => lit.color.copy(full).multiplyScalar(strength) };
}

/** Clear glass, which shows what is around it at its edges, and the Sun as a small bright spot. */
function canopyGlass({ sun, sunColour, planet, planetColour }: Daylight): ShaderMaterial {
  return new ShaderMaterial({
    ...LIGHT_ON_TOP,
    uniforms: { sun, sunColour, planet, planetColour },
    vertexShader: /* glsl */ `
      varying vec3 facing, seen;
      void main() {
        facing = normalize(mat3(modelMatrix) * normal);
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        seen = at.xyz;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sun, sunColour, planet, planetColour;
      varying vec3 facing, seen;
      void main() {
        vec3 eye = normalize(-seen), out_ = normalize(facing);
        float edge = 1.0 - max(0.0, dot(out_, eye));
        float mirror = 0.045 + 0.955 * edge * edge * edge * edge * edge;
        vec3 back = reflect(-eye, out_);
        float spot = max(0.0, dot(back, sun));
        vec3 light = mirror * (planetColour * 4.0 * smoothstep(0.5, 0.62, dot(back, planet)) + vec3(0.05, 0.055, 0.065));
        light += sunColour * (mirror * (6.0 * pow(spot, 900.0) + 0.35 * pow(spot, 40.0)));
        gl_FragColor = vec4(light, 0.1 + 0.5 * mirror);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
