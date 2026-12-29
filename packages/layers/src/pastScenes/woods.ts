import { Color, HalfFloatType, InstancedBufferAttribute, InstancedMesh, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OrthographicCamera, PlaneGeometry, Scene, WebGLRenderTarget, type BufferGeometry, type Texture, type WebGLRenderer } from 'three';
import { inAir, type AirUniforms } from './air';
import type { Standing } from './plants';

/** A tree to take a picture of, and how high and how wide it is. */
export interface Model {
  leaves: BufferGeometry;
  wood: BufferGeometry;
  high: number;
  wide: number;
}

const [WIDE, HIGH] = [256, 512];

/** Takes a picture of trees from the side, next to each other, for all those that are far away. */
function pictureOf(gl: WebGLRenderer, models: readonly Model[], leaves: Texture): WebGLRenderTarget {
  const target = new WebGLRenderTarget(WIDE * models.length, HIGH, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, samples: 4 });
  const scene = new Scene();
  const [leafy, woody] = [new MeshBasicMaterial({ map: leaves, vertexColors: true, side: 2, alphaTest: 0.42 }), new MeshBasicMaterial({ vertexColors: true, color: new Color(0.115, 0.084, 0.062) })];
  models.forEach((model, i) => {
    const group = new Object3D();
    group.add(new Mesh(model.leaves, leafy), new Mesh(model.wood, woody));
    // As wide as its column, whatever its size.
    group.scale.set(1 / model.wide, 0.01, 1 / model.high);
    group.position.set(i + 0.5, 0, 0);
    scene.add(group);
  });
  const camera = new OrthographicCamera(0, models.length, 1, 0, 0, 2);
  camera.position.set(0, -1, 0);
  camera.up.set(0, 0, 1);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const before = { target: gl.getRenderTarget(), colour: gl.getClearColor(new Color()), alpha: gl.getClearAlpha(), clears: gl.autoClear, shadows: gl.shadowMap.enabled };
  gl.shadowMap.enabled = false;
  gl.setRenderTarget(target);
  // What shows at the edges of the leaves, where the picture gets smaller.
  gl.setClearColor(new Color(0.03, 0.045, 0.018), 0);
  gl.clear();
  gl.autoClear = false;
  gl.render(scene, camera);
  gl.autoClear = before.clears;
  gl.setClearColor(before.colour, before.alpha);
  gl.setRenderTarget(before.target);
  gl.shadowMap.enabled = before.shadows;
  leafy.dispose();
  woody.dispose();
  return target;
}

export interface Woods {
  mesh: InstancedMesh;
  dispose(): void;
}

/** Trees that are too far away to have a shape: each is a picture that turns to whoever looks. `kind` says which of the models each of them is. */
export function woods(gl: WebGLRenderer, models: readonly Model[], leaves: Texture, all: readonly (Standing & { kind: number })[], air: AirUniforms): Woods {
  const picture = pictureOf(gl, models, leaves);
  const card = new PlaneGeometry(1, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const kinds = new Float32Array(2 * all.length);
  const look = inAir(new MeshStandardMaterial({ map: picture.texture, roughness: 1, alphaTest: 0.35, alphaToCoverage: true }), air, {
    vertexTop: 'attribute vec2 kind;',
    turn: /* glsl */ `
      vec3 foot = instanceMatrix[3].xyz;
      vec2 towards = normalize(toStage[3].xy - foot.xy);
      vec3 right = vec3(-towards.y, towards.x, 0.0);
      // Lit like something round.
      objectNormal = normalize(vec3(towards * 0.55, 0.0) + right * position.x * 1.7 + vec3(0.0, 0.0, 0.25 + 0.7 * position.z));`,
    bend: /* glsl */ `
      transformed = right * position.x * kind.y + vec3(0.0, 0.0, position.z);
      vMapUv.x = (vMapUv.x + kind.x) / ${models.length.toFixed(1)};`,
    colour: /* glsl */ `
      vec2 texels = fwidth(vMapUv) * vec2(textureSize(map, 0));
      diffuseColor.a *= 1.0 + 0.6 * max(0.0, log2(max(texels.x, texels.y)));`,
    through: 0.5,
  });
  const mesh = new InstancedMesh(card, look, all.length);
  const one = new Object3D();
  all.forEach(({ at, size, kind, tint }, i) => {
    const { high, wide } = models[kind]!;
    one.position.set(...at);
    one.scale.setScalar(size * high);
    one.updateMatrix();
    mesh.setMatrixAt(i, one.matrix);
    if (tint) mesh.setColorAt(i, tint);
    // Some are slim and some spread out, so that no two look alike.
    kinds.set([kind, (wide / high) * (0.68 + 0.5 * ((i * 0.618) % 1))], 2 * i);
  });
  card.setAttribute('kind', new InstancedBufferAttribute(kinds, 2));
  mesh.frustumCulled = false;
  return { mesh, dispose: () => picture.dispose() };
}
