import { Color, ShaderMaterial, Vector3 } from 'three';

/**
 * What the outside of a material shows between a few centimetres and a few micrometres. All
 * of it is drawn in: only the sizes, and how much there is of each kind, follow what is known.
 */
export type Skin = 'metal' | 'granite' | 'concrete' | 'leaf' | 'grass' | 'petal' | 'hair' | 'frost';

/**
 * Functions for shaders, one for each skin. They get the plain colour, and the place in micrometres from the middle
 * of the opening. `vNormalInside` has to say which way the surface faces, in the same axes.
 */
export const skinCode = /* glsl */ `
  vec2 scatter(vec2 cell) {
    return fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453);
  }

  // Patches side by side. Returns which one this is, how far the nearest border is, and how far its middle.
  vec4 patches(vec2 at, float uneven) {
    vec2 home = floor(at + 0.5);
    float best = 9.0;
    float second = 9.0;
    vec2 found = vec2(0.0);
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 cell = home + vec2(float(i), float(j));
      // The one with the opening stays in the middle.
      vec2 seed = cell + (cell == vec2(0.0) ? vec2(0.0) : (scatter(cell) - 0.5) * uneven);
      float far = distance(at, seed);
      if (far < best) { second = best; best = far; found = cell; }
      else second = min(second, far);
    }
    return vec4(found, second - best, best);
  }

  // From 1, while there is room to show patches, to 0, once they are too small.
  float room(vec2 at) {
    return 1.0 - smoothstep(0.1, 0.4, fwidth(at.x) + fwidth(at.y));
  }

  // Many crystals side by side, each turned its own way, so each shines a little differently.
  vec3 metal(vec3 plain, vec3 place) {
    vec2 at = place.xy / 70.0;
    vec4 crystal = patches(at, 0.7);
    return plain * (1.0 + (0.28 * (scatter(crystal.xy + 7.0).x - 0.5) - 0.35 * (1.0 - smoothstep(0.02, 0.05, crystal.z))) * room(at));
  }

  // Pink and white feldspar, grey quartz and black mica. The opening is in a pink one.
  vec3 granite(vec3 plain, vec3 place) {
    vec2 bend = vec2(sin(place.y / 700.0) + 0.5 * sin(place.y / 260.0 + 1.0), sin(place.x / 620.0 + 2.0) + 0.5 * sin(place.x / 230.0)) * 110.0;
    vec2 at = (place.xy + bend * smoothstep(200.0, 900.0, length(place.xy))) / 2600.0;
    vec4 crystal = patches(at, 0.8);
    float kind = crystal.xy == vec2(0.0) ? 0.0 : scatter(crystal.xy + 3.0).x;
    vec3 color = kind < 0.35 ? vec3(0.56, 0.32, 0.25) : kind < 0.65 ? vec3(0.62, 0.59, 0.53) : kind < 0.93 ? vec3(0.27, 0.27, 0.28) : vec3(0.025, 0.022, 0.02);
    color *= 0.86 + 0.28 * scatter(crystal.xy + 11.0).y;
    color *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.03, crystal.z));
    return mix(plain, color, 1.0 - smoothstep(0.35, 1.3, fwidth(at.x) + fwidth(at.y)));
  }

  // Pebbles and sand of many sizes, with cement in between.
  vec3 concrete(vec3 plain, vec3 place) {
    vec3 seen = plain;
    // The finest sand first, and up to pebbles.
    float size = 90.0;
    for (int i = 0; i < 5; i++) {
      vec2 shift = size < 1000.0 ? vec2(0.5) : vec2(0.45, -0.4);
      vec2 at = place.xy / size + shift;
      vec4 stone = patches(at, 0.5);
      vec2 luck = scatter(stone.xy + 5.0 + size);
      float edge = 0.24 + 0.2 * luck.y;
      float blur = fwidth(at.x) + fwidth(at.y);
      // The opening is in the cement, so no stone reaches it. Larger ones stay further away.
      vec2 middle = stone.xy + (stone.xy == vec2(0.0) ? vec2(0.0) : (scatter(stone.xy) - 0.5) * 0.5) - shift;
      float there = (luck.x < 0.5 && (length(middle) - edge) * size > (i == 0 ? 110.0 : 300.0) ? 1.0 : 0.0) * (1.0 - smoothstep(edge - 0.03 - blur, edge + blur, stone.w)) * (1.0 - smoothstep(0.3, 1.2, blur));
      vec3 color = mix(vec3(0.24, 0.21, 0.18), vec3(0.5, 0.44, 0.36), scatter(stone.xy + 9.0).x);
      seen = mix(seen, color, there);
      size = i == 0 ? 300.0 : size * 3.4;
    }
    return seen;
  }

  // Cells that fit like pieces of a puzzle, and between them the pores through which a leaf breathes.
  vec3 pored(vec3 plain, vec2 at, float share) {
    vec4 cell = patches(at, 0.8);
    float show = room(at);
    vec3 seen = plain * (1.0 + show * (0.16 * (scatter(cell.xy + 2.0).x - 0.5) - 0.32 * (1.0 - smoothstep(0.02, 0.09, cell.z))));
    if (cell.xy != vec2(0.0) && scatter(cell.xy + 4.0).y < share) {
      // Two lips around a slit.
      vec2 from = at - cell.xy - (scatter(cell.xy) - 0.5) * 0.8;
      float ring = length(from * vec2(1.0, 1.7));
      seen = mix(seen, plain * 1.25, show * (1.0 - smoothstep(0.3, 0.34, ring)));
      seen = mix(seen, plain * 0.12, show * (1.0 - smoothstep(0.1, 0.14, length(from * vec2(0.55, 2.6)))));
    }
    return seen;
  }

  vec3 leaf(vec3 plain, vec3 place) {
    vec2 wave = vec2(sin(place.y / 5.0), sin(place.x / 5.5 + 1.0)) * 2.2;
    return pored(plain, (place.xy + wave) / 34.0, 0.16);
  }

  // In grass the cells are long and lie in rows.
  vec3 grass(vec3 plain, vec3 place) {
    float row = floor(place.y / 17.0 + 0.5);
    return pored(plain, vec2(place.x / 85.0 + 0.37 * row, place.y / 17.0), 0.1);
  }

  vec3 petal(vec3 plain, vec3 place) {
    vec2 at = place.xy / 17.0;
    vec4 cell = patches(at, 0.7);
    // Each cell bulges.
    return plain * (1.0 + room(at) * (0.35 * (0.45 - cell.w) - 0.25 * (1.0 - smoothstep(0.02, 0.1, cell.z))));
  }

  // The outside of a hair is covered in scales that overlap like tiles. Its end is cut straight, and shows the long cells inside.
  vec3 hair(vec3 plain, vec3 place) {
    float far = length(place.xy);
    float fine = 1.0 - smoothstep(0.1, 0.5, fwidth(far));
    vec2 across = place.xy / 5.0;
    float space = room(across);
    float turn = atan(place.y, place.x);
    float along = (place.z + 2.6 * sin(turn * 3.0) + 1.4 * sin(turn * 7.0 + 1.0)) / 7.5;
    float show = 1.0 - smoothstep(0.1, 0.4, fwidth(along));
    vec4 cell = patches(across, 0.8);
    float shell = smoothstep(31.0, 31.6, far);
    vec3 inner = plain * (1.0 + space * (0.25 * (scatter(cell.xy).x - 0.5) - 0.4 * (1.0 - smoothstep(0.02, 0.1, cell.z))));
    float layer = abs(fract(far / 0.55) - 0.5);
    vec3 end = mix(inner, plain * (1.25 - 0.5 * (1.0 - smoothstep(0.05, 0.15, layer)) * fine), shell);
    float tile = fract(along);
    vec3 side = plain * (1.0 + show * (0.3 * (tile - 0.5) - 0.5 * (1.0 - smoothstep(0.0, 0.08, tile))));
    return vNormalInside.z > 0.5 ? end : side;
  }

  // A chip in glass: shell-shaped steps, and white where it is rough.
  vec3 frost(vec3 plain, vec3 place) {
    float far = length(place.xy);
    float wave = 0.5 + 0.5 * sin(sqrt(far) * 2.4 + 0.6 * sin(atan(place.y, place.x) * 5.0));
    return plain * (0.93 + 0.14 * wave * (1.0 - smoothstep(0.5, 2.0, fwidth(sqrt(far) * 2.4))));
  }
`;

/** The same skins on something larger, such as a whole boulder, whose shape is given in metres. */
export function skinMaterial(skin: Skin, color: number): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { material: { value: new Color(color) }, light: { value: new Vector3(0, 0, 1) }, brightness: { value: 1 } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vPlace;
      varying vec3 vNormal;
      varying vec3 vNormalInside;
      void main() {
        vPlace = position * 1e6;
        vNormalInside = normal;
        vNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 material;
      uniform vec3 light;
      uniform float brightness;
      varying vec3 vPlace;
      varying vec3 vNormal;
      varying vec3 vNormalInside;
      ${skinCode}
      void main() {
        // The pattern is flat, so each side gets it from the direction it faces.
        vec3 faces = abs(vNormalInside);
        vec3 place = faces.z >= max(faces.x, faces.y) ? vPlace : faces.x > faces.y ? vPlace.yzx + vec3(9e4, 5e4, 0.0) : vPlace.xzy + vec3(4e4, 8e4, 0.0);
        float lit = 0.522 + 0.637 * max(dot(normalize(vNormal), light), 0.0);
        gl_FragColor = vec4(${skin}(material, place) * lit * brightness, 1.0);
        #include <logdepthbuf_fragment>
      }`,
  });
}
