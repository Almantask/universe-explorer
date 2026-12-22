import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LineBasicMaterial,
  LineLoop,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { PointField, smoothstep, type CameraPose, type LayeredRenderer } from '@universe/engine';
import { edgeOfUniverse } from './clouds';
import { PlaceholderGlobe } from './globe';
import { addScaleRings, ringOpacity, type ScaleRing } from './rings';
import { ORBITS_AU, type Body, type PlaceholderWorld } from './world';

export interface PlaceholderScene {
  rings: ScaleRing[];
  /** Adjust anything that depends on where the camera is. */
  update(pose: CameraPose): void;
}

/** Draws the placeholder world. Sizes and distances are real, the objects are invented. */
export function buildPlaceholderScene(world: PlaceholderWorld, renderer: LayeredRenderer, pointScale: number): PlaceholderScene {
  const { tree } = world;
  const root = (id: string) => renderer.rootOf(tree.get(id));

  const edgeData = edgeOfUniverse();
  const edge = new PointField(edgeData.positions, edgeData.colors, { size: 1.4 * pointScale, opacity: 0.55 });
  root('universe').add(world.galaxies.points, edge.points);
  renderer.onBeforeRender(tree.get('universe'), ({ local }) => world.galaxies.follow(local.position));

  root('galaxy').add(world.stars.points);
  renderer.onBeforeRender(tree.get('galaxy'), ({ local }) => world.stars.follow(local.position));

  const orbits = new LineBasicMaterial({ color: 0x8a7bd1, transparent: true, depthWrite: false });
  const markers = planetMarkers(world, pointScale);
  root('system').add(...ORBITS_AU.map((radius) => new LineLoop(orbitCircle(radius), orbits)), markers.points);

  for (const body of world.bodies) {
    if (body.eyeHeight === null) {
      renderer.rootOf(body.frame).add(starBall(body));
      continue;
    }
    const globe = new PlaceholderGlobe(body.radiusMetres, body.color);
    renderer.rootOf(body.frame).add(globe.group);
    renderer.onBeforeRender(body.frame, (view) => globe.update(view));
  }
  root('ground').add(house());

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

  const rings = addScaleRings(tree, renderer);
  const distant = [world.galaxies, edge].map(({ points }) => ({ material: points.material, opacity: points.material.opacity }));

  return {
    rings,
    update(pose) {
      const home = world.metresTo(pose, tree.get('ground'));
      for (const ring of rings) {
        ring.material.opacity = ringOpacity(ring.radiusMetres, home);
        ring.material.visible = ring.material.opacity > 0.01;
      }

      // Other galaxies are barely visible from inside one.
      const galaxy = world.galaxyAround(pose.frame);
      const outside = galaxy ? smoothstep((Math.log10(world.metresTo(pose, galaxy)) - 20.3) / 1.5) : 1;
      for (const { material, opacity } of distant) material.opacity = opacity * (0.12 + 0.88 * outside);

      // Orbit lines are straight segments, so hide them before the corners show.
      const bodies = galaxy === tree.get('galaxy') ? world.bodies : [];
      const nearest = Math.min(Infinity, ...bodies.map((body) => world.metresTo(pose, body.frame) - body.radiusMetres));
      const sun = world.metresTo(pose, tree.get('system'));
      orbits.opacity = 0.7 * smoothstep((Math.log10(Math.max(nearest, 1)) - 9.3) / 0.8) * smoothstep(15 - Math.log10(sun));
      orbits.visible = orbits.opacity > 0.01;
    },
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

function orbitCircle(radius: number): BufferGeometry {
  const positions = new Float32Array(1024 * 3);
  for (let i = 0; i < 1024; i++) {
    const a = (i / 1024) * 2 * Math.PI;
    positions.set([radius * Math.cos(a), radius * Math.sin(a), 0], i * 3);
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3));
}

/** A house whose front door is at the ground frame's origin, facing south. */
function house(): Group {
  const group = new Group();
  const add = (geometry: BufferGeometry, color: number, x: number, y: number, z: number) => {
    const mesh = new Mesh(geometry, new MeshLambertMaterial({ color, side: DoubleSide }));
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  add(new BoxGeometry(10, 8, 5), 0xd9cdb8, 0, 4, 2.5);
  add(gableRoof(11.4, 9.4, 3), 0x8c4a3a, 0, 4, 5);
  add(new BoxGeometry(1.1, 0.06, 2.2), 0x2f5d50, 0, -0.03, 1.1);
  add(new BoxGeometry(0.08, 0.06, 0.08), 0xe2c36b, 0.4, -0.08, 1.1);
  for (const x of [-3, 3]) {
    for (const z of [1.5, 3.8]) add(new BoxGeometry(1.4, 0.06, 1.1), 0x6fa3bf, x, -0.03, z);
  }
  add(new BoxGeometry(1.4, 12, 0.04), 0xb7ad9c, 0, -6, 0.02);

  for (let x = -14; x <= 14; x += 1) {
    if (Math.abs(x) < 1.5) continue;
    add(new BoxGeometry(0.1, 0.1, 1), 0xe9e4da, x, -12, 0.5);
  }
  for (const [x, y, size] of [[-11, -6, 1], [12, -3, 1.3], [-13, 9, 1.5], [15, 14, 1.1], [-24, -20, 1.4], [27, -26, 1.6]] as const) {
    const trunk = add(new CylinderGeometry(0.2 * size, 0.28 * size, 2 * size, 8), 0x6b4f3a, x, y, size);
    const crown = add(new ConeGeometry(1.7 * size, 5 * size, 10), 0x4c7a4f, x, y, 4 * size);
    trunk.rotation.x = crown.rotation.x = Math.PI / 2;
  }
  return group;
}

function gableRoof(width: number, depth: number, height: number): BufferGeometry {
  const [w, d, h] = [width / 2, depth / 2, height];
  const corners = {
    sw: [-w, -d, 0], se: [w, -d, 0], ne: [w, d, 0], nw: [-w, d, 0], west: [-w, 0, h], east: [w, 0, h],
  };
  const faces: (keyof typeof corners)[] = [
    'sw', 'se', 'east', 'sw', 'east', 'west', 'ne', 'nw', 'west', 'ne', 'west', 'east', 'nw', 'sw', 'west', 'se', 'ne', 'east',
  ];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(faces.flatMap((c) => corners[c])), 3));
  geometry.computeVertexNormals();
  return geometry;
}
