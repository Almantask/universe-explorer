import { BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineLoop, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three';
import { PARSEC, PointField, smoothstep, type CameraPose, type LayeredRenderer } from '@universe/engine';
import { Globe, PLANETS, RequestQueue, Rings, type Ephemeris } from '@universe/layers';
import { PLANET_MAPS, SATURN_RINGS } from '../sources';
import { edgeOfUniverse } from './clouds';
import { addScaleRings, ringOpacity, type ScaleRing } from './rings';
import type { Body, PlaceholderWorld } from './world';

const ORBIT_POINTS = 1024;
/** By day, stars start loading at this many metres, well before the sky is thin enough to see them. */
const STARS_FROM = 2000;

export interface PlaceholderScene {
  rings: ScaleRing[];
  /** Whether planet pictures are still on their way. */
  readonly busy: boolean;
  /** Adjust anything that depends on where the camera is. */
  update(pose: CameraPose): void;
  /** Call after drawing, to start loading what was found missing. */
  flush(): void;
  /** Get ready in the background for what comes into view later. */
  prepare(): Promise<void>;
}

export interface SceneOptions {
  world: PlaceholderWorld;
  renderer: LayeredRenderer;
  ephemeris: Ephemeris;
  pointScale: number;
  /** Something has arrived, so the view needs drawing again. */
  onChange: () => void;
}

/** Draws everything. The Solar System and the stars are real; the shape of the Milky Way and the other galaxies are invented. */
export function buildPlaceholderScene({ world, renderer, ephemeris, pointScale, onChange }: SceneOptions): PlaceholderScene {
  const { tree } = world;
  const root = (id: string) => renderer.rootOf(tree.get(id));
  const queue = new RequestQueue();
  queue.onDone = onChange;

  const edgeData = edgeOfUniverse();
  const edge = new PointField(edgeData.positions, edgeData.colors, { size: 1.4 * pointScale, opacity: 0.55 });
  root('universe').add(world.galaxies.points, edge.points);
  renderer.onBeforeRender(tree.get('universe'), ({ local }) => world.galaxies.follow(local.position));

  root('galaxy').add(world.spiral.points, world.stars.group);
  renderer.onBeforeRender(tree.get('galaxy'), (view) => {
    world.spiral.follow(view.local.position);
    const height = world.heightOverEarth(view.pose);
    const hidden = world.earth.hidesStars(height);
    // From the street by day there is no hurry to load them.
    if (hidden && height < STARS_FROM) world.stars.hide();
    else world.stars.update(view, hidden);
  });

  const orbits = new LineBasicMaterial({ color: 0x8a7bd1, transparent: true, depthWrite: false });
  const markers = planetMarkers(world, pointScale);
  const paths = ['Earth', ...PLANETS.map(({ name }) => name)].map((name) => new LineLoop(orbitLine(ephemeris, name), orbits));
  root('system').add(...paths, markers.points);

  for (const body of world.bodies) {
    const { frame, planet } = body;
    if (body.name === 'Earth') {
      renderer.rootOf(frame).add(world.earth.group);
      renderer.onBeforeRender(frame, (view) => world.earth.update(view));
    } else if (planet) {
      const globe = new Globe({ name: planet.name, radius: planet.radiusMetres, flattening: planet.flattening, color: planet.color, map: PLANET_MAPS[planet.name]!, queue });
      renderer.rootOf(frame).add(globe.group);
      renderer.onBeforeRender(frame, (view) => globe.update(view));
    } else {
      renderer.rootOf(frame).add(starBall(body));
    }
  }

  const saturn = tree.get('saturn');
  const rings = new Rings({ ...SATURN_RINGS, planetRadius: PLANETS.find(({ name }) => name === 'Saturn')!.radiusMetres, queue });
  const sunFromSaturn = tree.transformPoint(tree.get('system'), saturn, new Vector3()).normalize();
  renderer.rootOf(saturn).add(rings.mesh);
  renderer.onBeforeRender(saturn, () => rings.update(sunFromSaturn));

  world.onAdd = (item) => {
    if ('star' in item) {
      renderer.rootOf(item.star.frame).add(starBall(item.star));
      return;
    }
    const { frame, stars } = item.galaxy;
    const { material } = stars.points;
    const { opacity } = material;
    renderer.rootOf(frame).add(stars.points);
    renderer.onBeforeRender(frame, ({ local }) => {
      stars.follow(local.position);
      // Fade in from a dot rather than appearing all at once.
      material.opacity = opacity * (1 - smoothstep((local.position.length() - 1e6) / 2.5e6));
    });
  };
  world.onRemove = (frame) => {
    for (const object of renderer.rootOf(frame).children) {
      if (!(object instanceof Mesh)) continue;
      object.geometry.dispose();
      object.material.dispose();
    }
    renderer.release(frame);
  };

  const scale = addScaleRings(tree, renderer);
  const distant = [world.galaxies, edge].map(({ points }) => ({ material: points.material, opacity: points.material.opacity }));
  const spiral = { material: world.spiral.points.material, opacity: world.spiral.points.material.opacity };

  return {
    rings: scale,
    get busy() {
      return queue.busy;
    },
    update(pose) {
      const height = world.heightOverEarth(pose);
      for (const ring of scale) {
        ring.material.opacity = ringOpacity(ring.radiusMetres, height);
        ring.material.visible = ring.material.opacity > 0.01;
      }

      // Invented dots must not pass for real stars, so from inside the Milky Way no galaxies are shown.
      const home = tree.get('galaxy');
      const galaxy = world.galaxyAround(pose.frame);
      const outside = galaxy ? smoothstep((Math.log10(world.metresTo(pose, galaxy)) - 20.6) / 1.2) : 1;
      const least = galaxy === home ? 0 : 0.12;
      for (const { material, opacity } of distant) {
        material.opacity = opacity * (least + (1 - least) * outside);
        material.visible = material.opacity > 0.002;
      }

      // The same goes for the picture of the spiral, until most of the real stars are behind you.
      const sun = world.metresTo(pose, tree.get('system'));
      spiral.material.opacity = spiral.opacity * smoothstep((Math.log10(sun / PARSEC) - 2.7) / 1.2);
      spiral.material.visible = spiral.material.opacity > 0.002;

      // Orbit lines are straight segments, so hide them before the corners show.
      const bodies = galaxy === home ? world.bodies : [];
      const nearest = Math.min(Infinity, ...bodies.map((body) => world.metresTo(pose, body.frame) - body.radiusMetres));
      orbits.opacity = 0.7 * smoothstep((Math.log10(Math.max(nearest, 1)) - 9.3) / 0.8) * smoothstep(15 - Math.log10(sun));
      orbits.visible = orbits.opacity > 0.01;
    },
    flush: () => queue.flush(),
    prepare: () => renderer.precompile(tree.get('planet'), (scene) => world.earth.prepare(scene)),
  };
}

/** Dots that keep the Sun and planets visible when their discs are too small to see. */
function planetMarkers(world: PlaceholderWorld, pointScale: number): PointField {
  const system = world.tree.get('system');
  const positions: number[] = [];
  const colors: number[] = [];
  for (const { frame, color } of world.bodies.filter((body) => body.name !== 'Moon')) {
    const at = world.tree.transformPoint(frame, system, new Vector3());
    const tint = new Color(color).offsetHSL(0, 0, 0.15);
    positions.push(at.x, at.y, at.z);
    colors.push(tint.r, tint.g, tint.b);
  }
  return new PointField(positions, colors, { size: 3 * pointScale, opacity: 1 });
}

function starBall(body: Body): Mesh {
  const mesh = new Mesh(new SphereGeometry(1, 96, 64), new MeshBasicMaterial({ color: body.color }));
  mesh.scale.setScalar(body.radiusMetres / body.frame.metresPerUnit);
  return mesh;
}

/** One trip around the Sun, starting where the planet is now, so that the line runs through it exactly. */
function orbitLine(ephemeris: Ephemeris, name: string): BufferGeometry {
  const positions = new Float32Array(ephemeris.orbit(name, ORBIT_POINTS).flatMap((point) => point.toArray()));
  return new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3));
}
