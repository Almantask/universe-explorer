import { Color, DoubleSide, FrontSide, ShaderMaterial, Vector3 } from 'three';

/**
 * What the outside of a material shows between a few centimetres and a few micrometres. All
 * of it is drawn in: only the sizes, and how much there is of each kind, follow what is known.
 */
export type Skin =
  | 'metal' | 'granite' | 'concrete' | 'leaf' | 'grass' | 'petal' | 'hair' | 'frost'
  | 'blood' | 'gauze' | 'fabric' | 'wood' | 'zinc' | 'water' | 'bead' | 'pad' | 'soil' | 'cells' | 'aluminium';
/** These go through all of the material, rather than lying on each of its sides. */
const SOLID: readonly Skin[] = ['wood', 'soil'];

/**
 * Functions for shaders, one for each skin. They get the plain colour, and the place in micrometres from the middle
 * of the opening. `vNormalInside` has to say which way the surface faces, in the same axes.
 */
export const skinCode = /* glsl */ `
  // What a skin can say besides its colour: how high the surface is here, in micrometres, how much
  // of the light it throws straight back, from 0 to 1, and how sharply.
  float relief = 0.0;
  float shine = 0.0;
  float polish = 40.0;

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

  // Something that rises and falls without a pattern, from 0 to 1.
  float waves(vec2 at) {
    vec2 cell = floor(at);
    vec2 part = at - cell;
    part *= part * (3.0 - 2.0 * part);
    return mix(mix(scatter(cell).x, scatter(cell + vec2(1.0, 0.0)).x, part.x), mix(scatter(cell + vec2(0.0, 1.0)).x, scatter(cell + 1.0).x, part.x), part.y);
  }

  float clouds(vec2 at) {
    return 0.5 * waves(at) + 0.27 * waves(at * 2.1 + 5.0) + 0.15 * waves(at * 4.3 + 9.0) + 0.08 * waves(at * 8.9 + 2.0);
  }

  // From 1, while something of so many micrometres can still be made out, to 0.
  float seenAt(vec3 place, float size) {
    return 1.0 - smoothstep(0.2, 0.8, length(fwidth(place)) / size);
  }

  // Light on a surface, with its relief and its shine. 'at' is where it is as seen from the camera, in units of so many micrometres, which depend on the frame it is drawn in.
  vec3 finish(vec3 color, vec3 normal, vec3 at, float unit, vec3 light, vec3 up) {
    vec3 dx = dFdx(at) * unit;
    vec3 dy = dFdy(at) * unit;
    vec3 one = cross(dy, normal);
    vec3 two = cross(normal, dx);
    float area = dot(dx, one);
    vec3 tilt = dFdx(relief) * one + dFdy(relief) * two;
    vec3 bent = tilt == vec3(0.0) ? normal : normalize(abs(area) * normal - sign(area) * tilt);
    // As bright as three.js makes everything around it.
    vec3 seen = color * (0.522 + 0.637 * max(dot(bent, light), 0.0));
    if (shine > 0.0) {
      vec3 back = normalize(-at);
      float facing = clamp(dot(bent, back), 0.0, 1.0);
      float smoothness = smoothstep(5.0, 400.0, polish);
      float mirrored = shine + (1.0 - shine) * pow(1.0 - facing, 5.0) * smoothness;
      // The sky, bright near the ground and blue above, and what is below it. A dull surface blurs the line in between.
      float high = dot(reflect(-back, bent), up);
      float blur = mix(0.6, 0.04, smoothness);
      vec3 sky = mix(vec3(0.13, 0.15, 0.1), mix(vec3(0.74, 0.8, 0.86), vec3(0.22, 0.4, 0.72), sqrt(max(high, 0.0))), smoothstep(-blur, blur, high));
      seen = mix(seen, sky, mirrored);
      seen += vec3(1.0, 0.96, 0.88) * min(3.0, mirrored * (polish + 8.0) * 0.06 * pow(max(dot(bent, normalize(back + light)), 0.0), polish));
    }
    return seen;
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

  // A wet drop. Where it gets thin, light comes through.
  vec3 blood(vec3 plain, vec3 place) {
    float edge = length(place.xy / vec2(4900.0, 3700.0));
    shine = 0.035;
    polish = 1400.0;
    return mix(plain, vec3(0.42, 0.012, 0.01), smoothstep(0.72, 1.02, edge) * 0.8);
  }

  // The pad of a plaster: short white fibres pressed flat. The blood creeps along them.
  vec3 gauze(vec3 plain, vec3 place) {
    float near = seenAt(place, 90.0);
    float strands = 0.0;
    float height = 0.0;
    for (int i = 0; i < 4; i++) {
      float turn = float(i) * 0.83 + 0.3;
      vec2 at = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * place.xy + 60.0 * vec2(0.0, waves(place.xy / 900.0 + float(i) * 7.0));
      float line = abs(fract(at.y / 95.0 + 0.5 * scatter(vec2(floor(at.x / 1400.0), float(i))).x) - 0.5);
      float own = 1.0 - smoothstep(0.08, 0.2, line);
      strands = max(strands, own);
      height = max(height, own * (1.0 - 0.2 * float(i)));
    }
    relief = 22.0 * height * near + 60.0 * clouds(place.xy / 700.0) * seenAt(place, 500.0);
    vec3 cloth = plain * (0.86 + 0.14 * mix(0.5, strands, near)) * (0.93 + 0.14 * clouds(place.xy / 2500.0));
    float reach = length((place.xy - vec2(700.0, -300.0)) / vec2(6900.0, 5200.0)) + 0.24 * (clouds(place.xy / 1500.0) - 0.5) + 0.1 * (waves(place.xy / vec2(500.0, 160.0)) - 0.5);
    float soaked = 1.0 - smoothstep(0.93, 1.07, reach);
    // It dries darker at its border.
    vec3 stain = mix(vec3(0.33, 0.012, 0.008), vec3(0.17, 0.008, 0.006), smoothstep(0.8, 0.98, reach)) * (0.8 + 0.4 * mix(0.5, strands, near));
    shine = 0.03 * soaked * (1.0 - smoothstep(0.6, 0.95, reach));
    polish = 60.0;
    return mix(cloth, stain, soaked * 0.96);
  }

  // Woven strips with small holes that let the skin breathe.
  vec3 fabric(vec3 plain, vec3 place) {
    vec2 at = place.xy / 330.0;
    float near = seenAt(place, 330.0);
    vec2 thread = abs(fract(at) - 0.5);
    float over = mod(floor(at.x) + floor(at.y), 2.0);
    float bulge = over > 0.5 ? cos(3.1416 * thread.y) * (0.6 + 0.4 * cos(6.2832 * thread.x)) : cos(3.1416 * thread.x) * (0.6 + 0.4 * cos(6.2832 * thread.y));
    vec2 grid = place.xy / 2100.0;
    grid.x += 0.5 * mod(floor(grid.y), 2.0);
    float hole = 1.0 - smoothstep(0.1, 0.14, length(fract(grid) - 0.5));
    hole *= seenAt(place, 600.0);
    relief = (70.0 * bulge * near) * (1.0 - hole) - 160.0 * hole;
    return plain * (0.9 + 0.16 * mix(0.6, bulge, near) + 0.06 * (clouds(place.xy / 3000.0) - 0.5)) * (1.0 - 0.72 * hole);
  }

  // Softwood, grey from rain and sun. Along z runs the trunk, and the years lie around its middle.
  vec3 wood(vec3 plain, vec3 place) {
    float beside = smoothstep(400.0, 5000.0, length(place.xy)) + smoothstep(400.0, 5000.0, abs(place.z));
    float wander = min(1.0, beside);
    vec2 from = place.xy - vec2(1500.0, -34000.0);
    from += wander * 5200.0 * (vec2(waves(vec2(place.z / 3.1e5, 3.5)), waves(vec2(place.z / 2.7e5, 9.5))) - 0.5);
    float turn = atan(from.x, from.y);
    float far = length(from);
    // A year ends just above the opening, as in the scan.
    float year = (far - 34121.0) / 2500.0 + wander * (0.35 * sin(turn * 2.0 + 1.0) + 2.6 * (waves(vec2(far / 9000.0, 1.5)) - 0.5) + 0.12 * (waves(vec2(turn * 9.0, far / 4000.0)) - 0.5));
    float part = fract(year);
    float rings = seenAt(place, 2500.0);
    float starts = 0.3 + 0.35 * scatter(vec2(floor(year), 4.0)).x;
    float late = smoothstep(starts, 0.95, part) * (1.0 - smoothstep(0.985, 1.0, part));
    late = mix(0.33, late, rings);
    vec3 facing = abs(normalize(cross(dFdx(place), dFdy(place))));
    float end = smoothstep(0.6, 0.85, facing.z);
    float dirt = clouds(vec2(place.x + place.y, place.z * 0.25) / 21000.0 + 3.0);
    // Clean wood is only right around the opening, where the scan has to fit in.
    float grey = smoothstep(200.0, 5000.0, max(length(place.xy), abs(place.z)));
    vec3 clean = mix(plain, vec3(0.36, 0.325, 0.27), 0.45);
    vec3 fresh = mix(clean * 1.1, clean * vec3(0.55, 0.47, 0.4), late);
    vec3 weathered = mix(vec3(0.27, 0.252, 0.228), vec3(0.115, 0.103, 0.09), late) * (0.72 + 0.6 * dirt);
    vec3 seen = mix(fresh, weathered, grey * clamp(1.15 * dirt + 0.3 - 0.1 * end, 0.0, 0.93));

    // Along the trunk: long fibres, and cracks that follow them.
    float around = dot(place.xy, vec2(0.83, 0.56));
    float fibres = waves(vec2(around / 210.0, place.z / 16000.0)) * 0.6 + waves(vec2(around / 75.0, place.z / 7000.0)) * 0.4;
    float fine = seenAt(place, 260.0);
    float split = abs(waves(vec2(around / 5200.0 + 40.0, place.z / 1.7e5)) - 0.5);
    float crack = (1.0 - smoothstep(0.006, 0.02, split)) * smoothstep(0.45, 0.6, waves(vec2(around / 9000.0, place.z / 9.0e4 + 7.0))) * seenAt(place, 500.0);
    // Across it: cells in rows that point away from the middle, rays, and cracks that do the same.
    vec2 cell = vec2(turn * 34000.0 / 32.0, far / mix(42.0, 24.0, late));
    vec2 hollow = abs(fract(cell) - 0.5);
    float pores = (1.0 - smoothstep(mix(0.34, 0.2, late), mix(0.42, 0.3, late), max(hollow.x, hollow.y))) * room(cell);
    float rays = smoothstep(0.62, 0.8, waves(vec2(turn * 34000.0 / 260.0, far / 9000.0))) * seenAt(place, 300.0);
    float open = abs(sin(turn * 7.0 + 0.9 + 0.35 * waves(vec2(far / 5000.0, 4.5))));
    float gash = (1.0 - smoothstep(0.004, 0.02, open)) * smoothstep(4500.0, 9000.0, length(place.xy)) * smoothstep(5000.0, 16000.0, far) * seenAt(place, 500.0);

    seen *= mix((0.72 + 0.56 * mix(0.5, fibres, fine)) * (1.0 - 0.8 * crack), (1.0 - 0.45 * pores) * (1.0 + 0.1 * rays) * (1.0 - 0.8 * gash), end);
    relief = mix((110.0 * fibres * fine + 70.0 * late * rings - 700.0 * crack) * wander, wander * (26.0 * late * rings - 700.0 * gash + 34.0 * waves(place.xy / 180.0) * fine) - 9.0 * pores, end);
    return seen;
  }

  // Zinc on steel: crystals like frost on a window, dull with age.
  vec3 zinc(vec3 plain, vec3 place) {
    vec4 crystal = patches(place.xy / 9000.0, 0.9);
    float near = seenAt(place, 5000.0);
    float spots = clouds(place.xy / 26000.0);
    relief = 25.0 * waves(place.xy / 800.0) * seenAt(place, 600.0);
    shine = 0.3 + 0.12 * near * (scatter(crystal.xy).x - 0.5) - 0.14 * spots;
    polish = 38.0;
    vec3 rust = vec3(0.17, 0.075, 0.03);
    float rusty = smoothstep(0.6, 0.74, clouds(place.xy / vec2(52000.0, 13000.0) + 11.0));
    shine *= 1.0 - 0.8 * rusty;
    return mix(plain * (0.85 + 0.3 * near * (scatter(crystal.xy + 4.0).y - 0.5)), rust, rusty * 0.75);
  }

  // Still water in a barrel. It is dark below, and shows the sky.
  vec3 water(vec3 plain, vec3 place) {
    shine = 0.021;
    polish = 3000.0;
    float near = seenAt(place, 9000.0);
    relief = near * (260.0 * clouds(place.xy / 43000.0) + 40.0 * waves(place.xy / 14000.0 + 3.0));
    // Pollen and dust that float on it.
    vec2 at = place.xy / 5200.0;
    vec4 speck = patches(at, 0.9);
    float there = step(0.72, scatter(speck.xy + 2.0).x) * (1.0 - smoothstep(0.05, 0.08, speck.w)) * seenAt(place, 900.0);
    return mix(plain, vec3(0.42, 0.36, 0.2), there * 0.8);
  }

  // A drop on a leaf. It shows the leaf below, darker at the side that light comes from, and brighter at the other.
  vec3 bead(vec3 plain, vec3 place) {
    float out_ = length(place.xy) / 4100.0;
    shine = 0.021;
    polish = 2600.0;
    float glow = smoothstep(0.35, 0.95, out_) * (0.5 - 0.5 * dot(normalize(place.xy + 1e-3), normalize(vec2(0.45, -0.5))));
    return plain * (1.0 - 0.35 * smoothstep(0.55, 1.0, out_)) + vec3(0.1, 0.2, 0.05) * glow;
  }

  // The top of a leaf that floats: veins that part from its middle, with a skin of wax.
  vec3 pad(vec3 plain, vec3 place) {
    vec2 from = place.xy - vec2(-9000.0, 26000.0);
    float turn = atan(from.y, from.x) * 11.0 / 6.2832;
    float far = length(from);
    float side = abs(fract(turn) - 0.5) * far * 6.2832 / 11.0;
    float vein = 1.0 - smoothstep(250.0, 900.0, side - 300.0 * (1.0 - far / 60000.0));
    vec4 net = patches(place.xy / 3300.0, 0.8);
    float small = (1.0 - smoothstep(0.02, 0.1, net.z)) * seenAt(place, 1500.0);
    float grainy = waves(place.xy / 60.0) * seenAt(place, 60.0);
    relief = -160.0 * vein * seenAt(place, 900.0) - 45.0 * small + 6.0 * grainy;
    shine = 0.045;
    polish = 55.0;
    float age = clouds(place.xy / 17000.0 + 4.0);
    return mix(plain, vec3(0.2, 0.2, 0.05), smoothstep(0.55, 0.8, age) * 0.7) * (0.9 + 0.1 * grainy) * (1.0 + 0.45 * vein + 0.22 * small);
  }

  // Compost: crumbs of many sizes, with paler bits of plants.
  vec3 soil(vec3 plain, vec3 place) {
    vec3 facing = abs(normalize(cross(dFdx(place), dFdy(place))));
    vec2 at = facing.z > max(facing.x, facing.y) ? place.xy : facing.x > facing.y ? place.yz + 4000.0 : place.xz + 9000.0;
    float height = 0.0;
    float dark = 0.0;
    float size = 5200.0;
    for (int i = 0; i < 4; i++) {
      float own = seenAt(place, size);
      // What is too small to be seen from here takes no time either.
      if (own > 0.0) {
        vec4 crumb = patches(at / size + float(i) * 3.7, 0.95);
        height += size * 0.2 * own * (0.75 - crumb.w) * step(0.25, scatter(crumb.xy).x);
        dark += own * 0.22 * (1.0 - smoothstep(0.03, 0.16, crumb.z));
      }
      size *= 0.3;
    }
    relief = height;
    vec2 bit = mat2(0.8, 0.6, -0.6, 0.8) * at / vec2(1900.0, 300.0);
    float strewn = seenAt(place, 400.0) * smoothstep(900.0, 1500.0, length(place));
    float there = 0.0;
    if (strewn > 0.0) {
      vec4 straw = patches(bit, 0.9);
      there = step(0.96, scatter(straw.xy + 8.0).x) * (1.0 - smoothstep(0.24, 0.3, straw.w)) * strewn;
    }
    vec3 earth = plain * (0.62 + 0.8 * clouds(at / 9000.0)) * (1.0 - dark);
    return mix(earth, vec3(0.24, 0.16, 0.075), there * 0.75);
  }

  // Half cells of silicon behind glass, with thin lines of silver that lead the current away.
  // The opening is between two of the lines. Sizes in micrometres.
  vec3 cells(vec3 plain, vec3 place) {
    float pixel = max(length(fwidth(place)), 1e-6);
    // Lines so wide, so far apart. Where they are finer than a pixel, their share of it.
    #define LINES(value, apart, wide) clamp((wide * 0.5 - abs(fract((value) / apart) - 0.5) * apart) / pixel + 0.5, 0.0, 1.0)
    float fingers = pixel > 400.0 ? 0.025 : max(LINES(place.y, 1510.0, 38.0) * min(1.0, 38.0 / pixel), 0.025 * smoothstep(150.0, 400.0, pixel));
    // The cell with the opening has its middle here.
    vec2 cell = (place.xy - vec2(9100.0, 6600.0)) / vec2(184000.0, 93000.0) + 0.5;
    vec2 home = floor(cell);
    vec2 inside = (cell - home - 0.5) * vec2(184000.0, 93000.0);
    float wires = LINES(place.x, 18200.0, 320.0) * min(1.0, 320.0 / pixel);
    vec2 border = vec2(91000.0, 45500.0) - abs(inside);
    // The corners that were cut off when the cell was round.
    float corner = (91000.0 + 45500.0 - 5200.0 - abs(inside.x) - abs(inside.y)) * 0.7071;
    float within = clamp(min(min(border.x, border.y), corner) / pixel + 0.5, 0.0, 1.0);
    vec3 blue = plain * (0.9 + 0.35 * scatter(home + 3.0).x);
    vec3 silver = vec3(0.42, 0.43, 0.44);
    // Clear of the edge of the cell the fingers stop.
    vec3 seen = mix(blue, silver, fingers * step(700.0, border.x));
    vec3 behind = vec3(0.62, 0.64, 0.65);
    seen = mix(behind, seen, within);
    seen = mix(seen, silver * 1.25, wires);
    shine = 0.026;
    polish = 900.0;
    relief = 2.2 * waves(place.xy / 1100.0) * seenAt(place, 900.0);
    return seen;
  }

  // Aluminium with a thin dull layer, drawn into shape along its length.
  vec3 aluminium(vec3 plain, vec3 place) {
    relief = 3.0 * waves(vec2(place.x / 260.0, place.y / 30000.0)) * seenAt(place, 260.0);
    shine = 0.34;
    polish = 70.0;
    return plain * (0.94 + 0.12 * waves(vec2(place.x / 700.0, place.y / 90000.0)));
  }
`;

/**
 * The same skins on something larger, such as a whole boulder. Its shape is given in units of so many micrometres,
 * in metres if nothing else is said. Where the pattern runs another way than the shape, as in planks that lie in
 * all directions, its geometry has an attribute `place`, in the same units.
 */
export function skinMaterial(skin: Skin, color: number, { unit = 1e6, placed = false, twoSided = false } = {}): ShaderMaterial {
  return new ShaderMaterial({
    side: twoSided ? DoubleSide : FrontSide,
    defines: { ...(placed && { PLACED: 1 }), ...((placed || SOLID.includes(skin)) && { SOLID: 1 }) },
    uniforms: { material: { value: new Color(color) }, light: { value: new Vector3(0, 0, 1) }, up: { value: new Vector3(0, 1, 0) }, brightness: { value: 1 }, unit: { value: unit } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float unit;
      #ifdef PLACED
        attribute vec3 place;
      #endif
      varying vec3 vPlace;
      varying vec3 vView;
      varying float vUnit;
      varying vec3 vTint;
      varying vec3 vNormal;
      varying vec3 vNormalInside;
      void main() {
        #ifdef PLACED
          vPlace = place * unit;
        #else
          vPlace = position * unit;
        #endif
        vec3 faces = normal;
        vec4 at = vec4(position, 1.0);
        vTint = vec3(1.0);
        #ifdef USE_INSTANCING
          // Many of the same shape. Each has another part of the pattern, in its own size.
          vPlace = vPlace * length(instanceMatrix[0].xyz) + 1e4 * fract(instanceMatrix[3].xyz * vec3(7.13, 5.71, 3.37));
          at = instanceMatrix * at;
          faces = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0], instanceMatrix[0]), dot(instanceMatrix[1], instanceMatrix[1]), dot(instanceMatrix[2], instanceMatrix[2]))));
        #endif
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #endif
        vNormalInside = normal;
        vNormal = normalMatrix * faces;
        vec4 seen = modelViewMatrix * at;
        vView = seen.xyz;
        vUnit = unit / length(modelViewMatrix[0].xyz);
        gl_Position = projectionMatrix * seen;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <logdepthbuf_pars_fragment>
      uniform vec3 material;
      uniform vec3 light;
      uniform vec3 up;
      uniform float brightness;
      varying vec3 vPlace;
      varying vec3 vView;
      varying float vUnit;
      varying vec3 vTint;
      varying vec3 vNormal;
      varying vec3 vNormalInside;
      ${skinCode}
      void main() {
        #ifdef SOLID
          vec3 place = vPlace;
        #else
          // The pattern is flat, so each side gets it from the direction it faces.
          vec3 faces = abs(vNormalInside);
          vec3 place = faces.z >= max(faces.x, faces.y) ? vPlace : faces.x > faces.y ? vPlace.yzx + vec3(9e4, 5e4, 0.0) : vPlace.xzy + vec3(4e4, 8e4, 0.0);
        #endif
        vec3 seen = ${skin}(material * vTint, place);
        vec3 normal = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
        gl_FragColor = vec4(finish(seen, normal, vView, vUnit, light, up) * brightness, 1.0);
        #include <logdepthbuf_fragment>
      }`,
  });
}
