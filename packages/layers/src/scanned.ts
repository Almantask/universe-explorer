import { BufferAttribute, BufferGeometry, DoubleSide, FrontSide, Group, Matrix2, Mesh, PlaneGeometry, ShaderMaterial, Vector2, Vector3, type Texture } from 'three';
import { edgeOf, lifeCode, type Alive, type Life } from './alive';
import { skinCode } from './skin';

/** Something that was scanned as a whole and cut in two: its outside, and a picture of the cut. In millimetres from the middle of the opening. */
export interface ScannedData {
  /** The file with its outside. */
  shape: string;
  /** The cut faces the camera. Where the picture of it is see-through, there is nothing. */
  cut: { file: string; from: [number, number]; to: [number, number] };
  low: [number, number, number];
  high: [number, number, number];
}

/** How far around the middle a grain takes over from the cut, as a share of the width of its widest picture. That one is all there is to see up to 0.38. */
export const TAKES_OVER = 0.375;
/** The cut is drawn on a sheet that is this much larger on each side, in millimetres, for what gets wider. */
const MARGIN = 14;
/** Files hold places in hundredths of a millimetre. */
const FILE_UNIT = 0.01;

/** The outside of something, from a file: two counts, the corners, the triangles, and a colour for each corner. */
export function scannedShape(file: ArrayBuffer): BufferGeometry {
  const [corners, triangles] = new Uint32Array(file, 0, 2) as unknown as [number, number];
  if (file.byteLength !== 8 + 9 * corners + 6 * triangles) throw new Error('Not a file with a shape');
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(new Int16Array(file, 8, 3 * corners), (value) => value * FILE_UNIT), 3));
  geometry.setAttribute('color', new BufferAttribute(new Uint8Array(file.slice(8 + 6 * (corners + triangles))), 3, true));
  geometry.setIndex(new BufferAttribute(new Uint16Array(file, 8 + 6 * corners, 3 * triangles), 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** A scan of something large enough to hold, cut in two. Around the opening it goes over into a grain without a border. */
export class Scanned {
  readonly object = new Group();
  readonly skins: ShaderMaterial[];
  private readonly body: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly face: Mesh<PlaneGeometry, ShaderMaterial>;
  private shaped = false;

  /** `wide` is how much the widest picture on the walls of the opening shows, and `depth` how far down its middle is, in micrometres. */
  constructor({ cut: { from, to } }: ScannedData, wide: number, depth: number, life?: Life) {
    const size = new Vector2(from[1] - from[0], to[1] - to[0]);
    const more = life ? 2 * MARGIN : 0;
    const face = new PlaneGeometry(size.x + more, size.y + more).translate((from[0] + from[1]) / 2, (to[0] + to[1]) / 2, 0);
    this.body = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(9), 3)), material(false, wide, size, from[0], to[0], life));
    this.body.geometry.setAttribute('normal', new BufferAttribute(new Float32Array(9), 3)).setAttribute('color', new BufferAttribute(new Uint8Array(9), 3, true));
    this.face = new Mesh(face, material(true, wide, size, from[0], to[0], life));
    this.skins = [this.body.material, this.face.material];
    for (const mesh of [this.body, this.face]) {
      mesh.visible = false;
      this.object.add(mesh);
    }
    this.object.position.z = depth * 1e-3;
  }

  /** Whether the opening can take over in the middle. */
  get complete(): boolean {
    return this.face.visible && this.face.material.uniforms.loaded!.value === 1;
  }

  setShape(file: ArrayBuffer): void {
    this.body.geometry.dispose();
    this.body.geometry = scannedShape(file);
    this.shaped = true;
    this.show();
  }

  setCut(picture: Texture | null): void {
    this.face.material.uniforms.cut!.value = picture;
    this.show();
  }

  /** Both at once: without the cut one would look into an empty shell. */
  private show(): void {
    this.body.visible = this.face.visible = this.shaped && this.face.material.uniforms.cut!.value !== null;
  }

  /** The widest picture on the walls of the opening goes on for a bit around it. */
  setPicture(picture: Texture | null): void {
    this.face.material.uniforms.picture!.value = picture;
    this.face.material.uniforms.loaded!.value = picture ? 1 : 0;
  }

  /** Puts everything where it was at some moment of its life. */
  live({ strain, whole }: Alive): void {
    for (const { uniforms } of this.skins) {
      uniforms.strain!.value = strain;
      uniforms.whole!.value = whole;
    }
  }

  /** Whether to leave out what a grain draws in its place. */
  makeRoom(open: boolean): void {
    for (const { uniforms } of this.skins) uniforms.hole!.value = open ? 1 : 0;
  }
}

function material(face: boolean, wide: number, size: Vector2, left: number, bottom: number, life?: Life): ShaderMaterial {
  const edge = edgeOf(life);
  return new ShaderMaterial({
    side: face ? FrontSide : DoubleSide,
    defines: { WIDE: (wide * 1e-3).toFixed(5), ...(face && { FACE: 1 }), ...(life && { LIFE: 1 }), ...(life === 'rots' && { ROTS: 1 }) },
    uniforms: {
      light: { value: new Vector3(0, 0, 1) },
      up: { value: new Vector3(0, 1, 0) },
      brightness: { value: 1 },
      hole: { value: 0 },
      strain: { value: new Matrix2(1, 0, 0, 1) },
      whole: { value: 0 },
      pores: { value: 1 },
      ...(face && { cut: { value: null }, picture: { value: null }, loaded: { value: 0 } }),
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      #ifdef LIFE
        uniform mat2 strain;
        uniform float whole;
        ${life ? lifeCode[life] : ''}
      #endif
      #ifndef FACE
        attribute vec3 color;
        varying vec3 vColor;
        varying float vHigh;
      #endif
      varying vec3 vPlace;
      varying vec3 vView;
      varying float vUnit;
      varying vec3 vNormal;
      varying vec3 vNormalInside;
      void main() {
        vec3 at = position;
        #ifndef FACE
          // The cut itself is drawn on its own, so that all of the rest is a little below it.
          vHigh = at.z;
          at.z = min(at.z, -0.04);
          vColor = color;
        #endif
        vPlace = at;
        #if defined(LIFE) && !defined(FACE)
          at.xy = after(at.xy);
        #endif
        vNormalInside = normal;
        vNormal = normalMatrix * normal;
        vec4 seen = modelViewMatrix * vec4(at, 1.0);
        vView = seen.xyz;
        vUnit = 1e3 / length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * seen;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 light;
      uniform vec3 up;
      uniform float brightness;
      uniform float hole;
      #ifdef LIFE
        uniform mat2 strain;
        uniform float whole;
        ${life ? lifeCode[life] : ''}
      #endif
      #ifdef FACE
        uniform sampler2D cut;
        uniform sampler2D picture;
        uniform float loaded;
      #else
        varying vec3 vColor;
        varying float vHigh;
      #endif
      varying vec3 vPlace;
      varying vec3 vView;
      varying float vUnit;
      varying vec3 vNormal;
      varying vec3 vNormalInside;
      ${skinCode}
      void main() {
        float away = length(vPlace.xy) / WIDE;
        #ifdef FACE
          vec2 was = vPlace.xy;
          #ifdef LIFE
            was = before(was);
          #endif
          vec2 share = (was - vec2(${left.toFixed(4)}, ${bottom.toFixed(4)})) / vec2(${size.x.toFixed(4)}, ${size.y.toFixed(4)});
          vec4 found = texture2D(cut, share);
          #ifdef LIFE
            if (min(share.x, share.y) < 0.0 || max(share.x, share.y) > 1.0) found.a = 0.0;
          #endif
          vec3 near = texture2D(picture, was / WIDE + 0.5).rgb;
          if (found.a < 0.5 || (hole > 0.5 && away < ${TAKES_OVER.toFixed(4)})) discard;
          // The same as on the grain, so that nobody sees where one ends and the other starts.
          vec3 seen = mix(found.rgb, near, loaded * (1.0 - smoothstep(${edge[0].toFixed(3)}, ${edge[1].toFixed(3)}, length(was) / WIDE)));
          #ifdef ROTS
            // Only what is still pale can turn brown.
            seen = mix(seen, seen * vec3(0.27, 0.13, 0.055), rotten(vec3(vPlace.xy, 0.0)) * smoothstep(0.16, 0.42, seen.g));
          #endif
          vec3 normal = normalize(vNormal);
        #else
          // Nothing of it may show in the opening, which goes about a millimetre down.
          if (hole > 0.5 && away < 0.5 && vPlace.z > -1.5) discard;
          // What shows through a gap in the cut lies deep inside, where little light gets.
          float inside = gl_FrontFacing ? smoothstep(-0.5, -0.1, vHigh) * smoothstep(0.5, 0.8, vNormalInside.z) : 1.0;
          // And its skin has the same colour from behind as all else in there.
          vec3 seen = gl_FrontFacing ? pow(vColor, vec3(2.2)) * mix(1.0, 0.16, inside) : vec3(0.042, 0.0085, 0.0045);
          #ifdef ROTS
            seen = mix(seen, seen * vec3(0.42, 0.3, 0.26), rotten(vPlace) * smoothstep(0.03, 0.12, seen.r));
          #endif
          vec3 normal = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
          shine = 0.03 * (1.0 - inside);
          polish = 45.0;
        #endif
        gl_FragColor = vec4(finish(seen, normal, vView, vUnit, light, up) * brightness, 1.0);
        #include <logdepthbuf_fragment>
      }`,
  });
}
