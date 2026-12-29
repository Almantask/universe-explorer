import { GRAIN } from '../grainTexture';
import { AIR } from './air';
import { GROUND } from './ground';
import { PEAK } from './rock';
import { LINES, LINES_OUT } from './rockShader';

/** How each part of the mountains is drawn. Places are in metres on the stage, and in kilometres in the rock. */

const LIGHT = /* glsl */ `
  /** What a colour looks like in the light of the Sun, of the sky, and of the ground around. */
  vec3 daylight(vec3 colour, vec3 normal, float sunny, float open) {
    vec3 sky = mix(horizon, zenith, 0.62 + 0.3 * max(normal.z, 0.0));
    return colour * (sunlight * max(dot(normal, sunWay), 0.0) * sunny + mix(below, sky, 0.5 + 0.5 * normal.z) * open);
  }
`;
const HEAD = /* glsl */ `
  uniform float moment;
  uniform vec4 lines;
  ${AIR}
  ${LINES}
  ${GROUND}
`;
/** The same for corners. */
const CORNERS = /* glsl */ `
  ${GRAIN}
  ${LINES}
  ${GROUND}
  ${LINES_OUT}
`;

/** What rock looks like up close, wherever it comes to light. */
const STONE = /* glsl */ `
  /** The colour of rock at a place, and how hard it is. \`from\` is where it once was, and \`steps\` is unevenness from large to small. */
  vec4 stoneAt(vec3 from, vec3 steps, float away) {
    float high = from.y + 0.02 * steps.x + 0.0022 * steps.y;
    vec4 layer = layerAt(high);
    // Thinner layers, down to the thickness of a hand.
    float fine = grainAt(vec3(high * 34.0, from.x * 0.09, 0.31)).x * exp(-away / 9000.0) + grainAt(vec3(high * 230.0, from.x * 0.7, 0.62)).x * exp(-away / 1400.0);
    layer.rgb *= 1.0 + 0.42 * fine;
    layer.a = clamp(layer.a + 0.3 * fine, 0.0, 1.0);
    // Deep down, heat has bent and streaked it.
    float gneiss = smoothstep(-3.2, -4.6, from.y);
    float streaks = grainAt(vec3(from.x * 0.05, high * 1.7 + 0.12 * steps.x, 0.77)).x + 0.6 * grainAt(vec3(from.x * 0.11, high * 7.0 + 0.3 * steps.x, 0.27)).x;
    layer.rgb = mix(layer.rgb, mix(vec3(0.085, 0.078, 0.078), vec3(0.26, 0.235, 0.215), smoothstep(-0.45, 0.5, streaks + 0.4 * fine)), 0.85 * gneiss);
    // Where it melted, pale granite has seeped into the cracks.
    float veins = abs(grainAt(vec3(from.x * 0.045 + 0.02 * steps.x, high * 0.21, 0.55)).x + 0.35 * grainAt(vec3(from.x * 0.19, high * 0.8, 0.15)).x);
    layer.rgb = mix(layer.rgb, vec3(0.42, 0.385, 0.35) * (1.0 + 0.2 * steps.y), smoothstep(0.05, 0.025, veins) * gneiss * smoothstep(0.8, 1.35, moment));
    // Asia is of granite and lava instead.
    float asia = smoothstep(15.6, 16.0, from.x + 0.5 * from.y + 0.5 * steps.x);
    vec3 granite = mix(vec3(0.3, 0.235, 0.2), vec3(0.19, 0.18, 0.18), smoothstep(-0.3, 0.4, grainAt(vec3(from.xy * vec2(0.12, 0.2), 0.4)).x + 0.4 * steps.x));
    layer = mix(layer, vec4(granite * (1.0 + 0.3 * steps.y), 0.8 + 0.2 * steps.x), asia);
    // Whatever lies on what was the floor of the sea is mud and gravel.
    float young = smoothstep(0.0, 0.012, high) * smoothstep(4200.0, 2600.0, vStage.z);
    vec3 gravel = mix(vec3(0.225, 0.188, 0.142), vec3(0.15, 0.128, 0.104), clamp(0.5 + 1.1 * grainAt(vec3(high * 4.2, from.x * 0.04, 0.2)).x + 0.7 * grainAt(vec3(high * 19.0, from.x * 0.1, 0.7)).x, 0.0, 1.0));
    return mix(layer, vec4(gravel * (1.0 + 0.25 * steps.y), 0.12), young);
  }
`;

/** The shadows of clouds that drift by. */
const CLOUDS = /* glsl */ `
  float clouded(vec3 at) {
    vec2 up = at.xy + sunWay.xy / max(sunWay.z, 0.2) * max(0.0, 4200.0 - at.z);
    float d = grainAt(vec3(up * 0.000021 + breeze * 0.00006, 0.63)).x + 0.45 * grainAt(vec3(up * 0.000083 + breeze * 0.00009, 0.21)).x;
    return 1.0 - 0.62 * smoothstep(0.12, 0.42, d) * smoothstep(5200.0, 3600.0, at.z);
  }
`;

const DEPTH_OUT = '#include <logdepthbuf_vertex>';

export const LAND_VERTEX = /* glsl */ `
  attribute vec3 place;
  uniform float capped;
  const vec2 PEAK = vec2(${PEAK.map((at) => at.toFixed(3)).join(', ')});
  varying vec3 vStage;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  ${CORNERS}
  void main() {
    linesAt(place.x);
    vec3 ground = groundAt(place.xy, vLineA.y);
    float steep = length(slopeAt(place.xy, vLineA.y, 0.12));
    float top = distance(place.xy, PEAK);
    float high = ground.x + gullies(place.xy * 1000.0, steep, place.z * 160000.0).x * (1.0 - smoothstep(4.0, 30.0, ground.z)) * smoothstep(0.0, 60.0, ground.x) * smoothstep(0.16, 0.5, top);
    // Something finer takes the place of the very top.
    high -= capped * 45.0 * smoothstep(0.09, 0.07, top);
    float far = max(0.0, length(place.xy) - 40.0);
    vStage = vec3(place.xy * 1000.0, high - far * far * 0.078);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vStage, 1.0);
    ${DEPTH_OUT}
  }
`;

export const LAND_FRAGMENT = /* glsl */ `
  varying vec3 vStage;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${HEAD}
  ${LIGHT}
  ${CLOUDS}
  ${STONE}
  void main() {
    #include <logdepthbuf_fragment>
    vec2 km = vStage.xy * 0.001;
    float away = length(vStage - eye);
    vec3 ground = groundAt(km, vLineA.y);
    vec2 look = looksAt(km, vLineA.y);
    vec2 slope = slopeAt(km, vLineA.y, 0.1);
    float large = length(slope);
    vec3 fine = gullies(vStage.xy, large, away);
    float ice = smoothstep(5.0, 32.0, ground.z);
    slope += fine.yz * (1.0 - ice);

    vec4 broad = grainAt(vStage * 0.00042);
    vec4 clods = grainAt(vStage * 0.0042) * exp(-away / 16000.0);
    vec4 crumbs = grainAt(vStage * 0.026) * exp(-away / 3200.0);
    vec4 grit = grainAt(vStage * 0.17) * exp(-away / 500.0);

    // Rock, with ledges where hard layers stand out from soft ones.
    vec3 from = rockAt(km.y, vStage.z * 0.001);
    vec4 stone = stoneAt(from, vec3(broad.x + 0.5 * clods.x, clods.x + crumbs.x, grit.x), away);
    float wide = clamp(0.0000016 * away, 0.004, 0.05);
    float ledge = layerAt(from.y + wide).a - layerAt(from.y - wide).a;
    slope *= 1.0 + clamp(1.6 * ledge, -0.65, 0.9) * smoothstep(0.35, 0.8, large) * (1.0 - ice);
    float steep = length(slope);
    slope += (clods.yz * 0.0042 * 11.0 + crumbs.yz * 0.026 * 1.7 + grit.yz * 0.17 * 0.26) * (0.25 + 0.75 * smoothstep(0.3, 0.9, large)) * (1.0 - 0.75 * ice);
    vec3 normal = normalize(vec3(-slope, 1.0));

    // Rain and lichen have made it darker than where it has just been cut.
    stone.rgb = mix(stone.rgb, vec3(0.115, 0.108, 0.104), 0.32 + 0.25 * smoothstep(-0.2, 0.5, broad.x + clods.x) + 0.24 * smoothstep(3500.0, 5500.0, vStage.z)) * (0.86 + 0.3 * smoothstep(-0.4, 0.4, clods.x + crumbs.x));
    float bare = smoothstep(0.62, 0.95, steep + 0.35 * clods.x + 0.2 * crumbs.x);
    vec3 scree = mix(stone.rgb, vec3(0.2, 0.19, 0.175), 0.62) * (1.0 + 0.35 * crumbs.x + 0.3 * grit.x);
    vec3 colour = mix(scree, stone.rgb * (1.0 + 0.3 * crumbs.x + 0.25 * grit.x), bare);

    // Plants grow as high as it is warm enough, and best where water comes by.
    float high = vStage.z + 380.0 * broad.x + 130.0 * clods.x;
    vec4 wide2 = grainAt(vec3(km * 0.071, 0.27));
    float wet = smoothstep(0.3, 0.7, look.y);
    float hollow = smoothstep(0.86, 0.62, look.x);
    float dry = smoothstep(4.0, 12.0, km.y - 0.5 * vLineA.y) * smoothstep(1200.0, 2600.0, vStage.z);
    float grass = smoothstep(lines.y + 500.0, lines.y - 500.0, high) * (1.0 - smoothstep(0.7, 1.2, steep + 0.3 * clods.x));
    vec3 meadow = mix(vec3(0.088, 0.1, 0.034), vec3(0.165, 0.145, 0.07), clamp(0.4 + 0.8 * wide2.x + 0.45 * broad.x + 0.35 * clods.x + 0.5 * dry - 0.3 * wet, 0.0, 1.0)) * (1.0 + 0.3 * crumbs.x);
    colour = mix(colour, meadow, grass * (1.0 - 0.75 * dry));
    float woods = smoothstep(lines.x + 250.0, lines.x - 350.0, high) * (1.0 - smoothstep(0.85, 1.35, steep + 0.3 * clods.x)) * (1.0 - dry);
    woods *= smoothstep(-0.25, 0.45, 0.1 + wide2.x + 0.55 * broad.x + 0.5 * clods.x + 0.5 * wet + 0.4 * hollow);
    // Crowns of trees, one beside the other.
    float crowns = grainAt(vec3(vStage.xy * 0.0125, 0.5)).x * exp(-away / 5200.0) + 0.6 * crumbs.x;
    vec3 leaves = mix(vec3(0.034, 0.05, 0.018), vec3(0.075, 0.092, 0.033), clamp(0.42 + 0.9 * crowns + 0.45 * broad.x , 0.0, 1.0));
    colour = mix(colour, leaves, woods);

    // Gravel in the beds of rivers, and water that winds through it.
    float river = smoothstep(0.62, 0.72, look.y + 0.05 * clods.x) * (1.0 - smoothstep(0.2, 0.5, large)) * step(0.0, vStage.z);
    colour = mix(colour, vec3(0.36, 0.33, 0.28) * (1.0 + 0.3 * crumbs.x), river);
    float water = river * smoothstep(0.7, 0.8, look.y + 0.06 * clods.x + 0.03 * crumbs.x);
    colour = mix(colour, vec3(0.07, 0.13, 0.13), water);
    // Beaches.
    float beach = smoothstep(26.0, 6.0, vStage.z + 14.0 * clods.x) * smoothstep(0.95, 0.6, moment);
    colour = mix(colour, vec3(0.5, 0.43, 0.31) * (1.0 + 0.15 * crumbs.x), beach * step(0.0, vStage.z));

    float open = look.x * (1.0 + 0.35 * crumbs.x + 0.25 * grit.x) * clamp(1.0 + 0.004 * fine.x, 0.55, 1.2);
    // Snow stays where it is cold and not too steep, and longer on the side away from the Sun.
    float cold = vStage.z + 330.0 * broad.x + 240.0 * clods.x - 260.0 * dot(normal.xy, normalize(sunWay.xy)) - lines.z;
    float lies = 1.0 - smoothstep(1.0, 1.5, steep + 0.75 * clods.x + 0.5 * crumbs.x + 0.25 * grit.x - 0.95 * smoothstep(0.0, 1900.0, cold) - 1.3 * clamp(ledge, -0.3, 0.3));
    float snow = smoothstep(-180.0, 380.0, cold) * lies;
    colour = mix(colour, vec3(0.86, 0.88, 0.92), snow);

    // Ice, with cracks across the way that it creeps, and rubble along its sides.
    vec3 blue = mix(vec3(0.6, 0.74, 0.82), vec3(0.25, 0.47, 0.6), clamp(0.5 * crumbs.x + 0.5 * large, 0.0, 1.0));
    float cracks = smoothstep(0.16, 0.42, grainAt(vec3(ground.x * 0.0085, vStage.xy * 0.0011)).x + 0.4 * crumbs.x) * smoothstep(0.1, 0.35, large) * exp(-away / 14000.0);
    vec3 glacier = mix(mix(vec3(0.72, 0.8, 0.85), blue, 0.5), vec3(0.08, 0.26, 0.38), 0.8 * cracks);
    float rubble = smoothstep(0.12, 0.4, grainAt(vec3(vStage.y * 0.0011, vStage.x * 0.00016, 0.3)).x + 0.3 * clods.x) * smoothstep(400.0, -500.0, cold);
    glacier = mix(glacier, vec3(0.23, 0.21, 0.195) * (1.0 + 0.4 * crumbs.x), 0.85 * rubble);
    colour = mix(colour, mix(glacier, vec3(0.86, 0.89, 0.93), smoothstep(-100.0, 500.0, cold) * (1.0 - cracks)), ice);

    float sunny = smoothstep(-26.0, 26.0, ground.y + 0.7 * fine.x) * clouded(vStage);
    vec3 light = daylight(colour, normal, sunny, open);
    // Light goes on through snow and comes out in the shade next to it.
    float white = max(snow, ice);
    light += colour * white * 0.06 * sunlight * smoothstep(-160.0, 40.0, ground.y);
    vec3 back = reflect((vStage - eye) / away, normalize(vec3(-0.2 * slope, 1.0)));
    light = mix(light, openSky(vec3(back.xy, abs(back.z))) * 0.8 + sunlight * sunny * pow(max(dot(back, sunWay), 0.0), 60.0), water * (0.1 + 0.9 * pow(1.0 - abs(dot(back, vec3(0.0, 0.0, 1.0))), 4.0)));
    gl_FragColor = vec4(developed(throughAir(light, vStage)), 1.0);
  }
`;

/** Where the ground has been cut open. */
export const CUT_VERTEX = /* glsl */ `
  /** How far north, and how far down from 0 to 1. */
  attribute vec3 place;
  varying vec3 vStage;
  varying float vDown;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  ${CORNERS}
  /** Where a shell is in the wall: north, up, how far the wall stands out there, and how far around it is even, in metres. */
  uniform vec4 held;
  /** How far the wall stands out, in metres. */
  float stands(vec2 yz, float hard) {
    return 150.0 * hard + 210.0 * grainAt(vec3(0.31, yz * 0.00016)).x + 70.0 * grainAt(vec3(0.72, yz * 0.0007)).x;
  }
  void main() {
    linesAt(0.0);
    vec3 ground = groundAt(vec2(0.0, place.x), vLineA.y);
    float steep = length(slopeAt(vec2(0.0, place.x), vLineA.y, 0.12));
    float high = ground.x + gullies(vec2(0.0, place.x * 1000.0), steep, place.z * 160000.0).x * (1.0 - smoothstep(4.0, 30.0, ground.z)) * smoothstep(0.0, 60.0, ground.x);
    vStage = vec3(0.0, place.x * 1000.0, mix(high, -9000.0, place.y));
    vDown = high - vStage.z;
    vec3 from = rockAt(place.x, vStage.z * 0.001);
    vStage.x = -smoothstep(0.0, 500.0, vDown) * max(0.0, 120.0 + stands(vStage.yz, layerAt(from.y).a));
    vStage.x = mix(vStage.x, -held.z, smoothstep(2.0 * held.w, held.w, distance(vStage.yz, held.xy)) * step(1.0, vDown));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vStage, 1.0);
    ${DEPTH_OUT}
  }
`;

export const CUT_FRAGMENT = /* glsl */ `
  varying vec3 vStage;
  varying float vDown;
  /** Where the shell is, north and up. */
  uniform vec4 held;
  /** Its way from lying flat. */
  uniform vec2 tilted;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${HEAD}
  ${LIGHT}
  ${STONE}
  void main() {
    #include <logdepthbuf_fragment>
    float away = length(vStage - eye);
    // Up close, around the shell: blocks between cracks, and what is rough on them. It goes along with the shell.
    float close = exp(-away / 90.0);
    vec2 by = vStage.yz - held.xy;
    float even = smoothstep(2.0 * held.w, held.w, length(by));
    vec3 beside = vec3(0.4, dot(by, tilted), dot(by, vec2(-tilted.y, tilted.x)));
    vec4 blocks = grainAt(beside * vec3(1.0, 0.05, 0.16));
    vec4 rough = grainAt(beside * 0.42);
    vec4 pocks = grainAt(beside * 1.9) * exp(-away / 30.0);
    vec4 broad = grainAt(vStage * 0.0005);
    vec3 from = rockAt(vStage.y * 0.001, vStage.z * 0.001);
    // What is small goes along with the rock as it moves.
    vec3 held = vec3(vStage.x, from.xy * 1000.0);
    vec4 clods = grainAt(held * 0.0036) * exp(-away / 20000.0);
    vec4 crumbs = grainAt(held * 0.021) * exp(-away / 4200.0);
    vec4 grit = grainAt(held * 0.15) * exp(-away / 600.0) * (1.0 - 0.8 * close);
    vec4 stone = stoneAt(from, vec3(0.6 * broad.x + 0.25 * clods.x, clods.x + crumbs.x, grit.x), away);
    // Hard layers stand out, and throw shadows on those below them.
    float wide = clamp(0.0000016 * away, 0.0025, 0.03);
    float old = step(from.y, 0.0);
    float over = mix(stone.a, layerAt(from.y + wide).a, old);
    float under = mix(stone.a, layerAt(from.y - wide).a, old);
    vec2 slope = vec2(0.0, 1.5 * (under - over));
    // Bulges and hollows, though fewer in the depths.
    vec4 stood = grainAt(vec3(0.31, vStage.yz * 0.00016)) * 210.0 * 0.00016 + grainAt(vec3(0.72, vStage.yz * 0.0007)) * 70.0 * 0.0007;
    slope += (stood.zw + clods.yz * 0.0036 * 7.0) * (1.0 - even) + crumbs.yz * 0.021 * 1.3 * (1.0 - 0.5 * even) + grit.yz * 0.15 * 0.15;
    vec2 uneven = blocks.yz * vec2(0.05, 0.16) * 0.4 + rough.yz * 0.045 + pocks.yz * 0.05;
    slope += close * (uneven.x * tilted + uneven.y * vec2(-tilted.y, tilted.x));
    vec3 normal = normalize(vec3(-1.0, -slope.x, -slope.y));
    vec3 colour = stone.rgb * (1.0 + 0.22 * crumbs.x + 0.22 * grit.x + close * (0.4 * rough.x + 0.3 * pocks.x + 0.25 * blocks.x));
    colour *= 1.0 - 0.7 * close * smoothstep(0.022, 0.0, abs(blocks.x + 0.1 * rough.x));
    // Cracks along the faults, and rock that has been ground to dust in them.
    float ground = smoothstep(0.09, 0.0, from.z + 0.03 * clods.x);
    colour = mix(colour, vec3(0.1, 0.075, 0.06) * (1.0 + 0.5 * crumbs.x), 0.75 * ground);
    // Water has run down over it.
    float runs = smoothstep(0.05, 0.5, grainAt(vec3(0.1, vStage.y * 0.0016, vStage.z * 0.00012)).x + 0.3 * clods.x);
    colour *= mix(1.0, 0.72, runs);
    float open = clamp(0.62 + 0.5 * (stone.a - 0.5) - 0.7 * max(0.0, over - stone.a), 0.15, 1.0) * (1.0 + 0.3 * crumbs.x);
    float sunny = 1.0 - 0.75 * smoothstep(0.05, 0.4, over - stone.a);
    // Soil and roots at the very top.
    colour = mix(colour, vec3(0.09, 0.062, 0.038), smoothstep(14.0, 3.0, vDown + 6.0 * crumbs.x) * smoothstep(lines.y, lines.y - 800.0, vStage.z) * step(0.0, vStage.z));
    vec3 light = daylight(colour, normal, sunny, open);
    gl_FragColor = vec4(developed(throughAir(light, vStage)), 1.0);
  }
`;

/** The sea, and where it has been cut open. */
export const SEA_VERTEX = /* glsl */ `
  attribute vec3 place;
  varying vec3 vStage;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float cut;
  ${CORNERS}
  void main() {
    linesAt(cut > 0.5 ? 0.0 : place.x);
    float far = max(0.0, length(place.xy) - 40.0);
    vStage = vec3(place.xy * 1000.0, -far * far * 0.078);
    if (cut > 0.5) vStage = vec3(-4.0, place.x * 1000.0, place.y * min(0.0, groundAt(vec2(0.0, place.x), vLineA.y).x));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vStage, 1.0);
    ${DEPTH_OUT}
  }
`;

export const SEA_FRAGMENT = /* glsl */ `
  varying vec3 vStage;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform float cut;
  ${HEAD}
  void main() {
    #include <logdepthbuf_fragment>
    vec2 km = vStage.xy * 0.001;
    float away = length(vStage - eye);
    vec3 way = (vStage - eye) / away;
    float sunHigh = max(sunWay.z, 0.0);
    vec3 lit = sunlight * sunHigh + 0.7 * zenith;
    if (cut > 0.5) {
      // Light fades on its way down, red first.
      float down = -vStage.z;
      float rays = 1.0 + 0.4 * grainAt(vec3((vStage.y + 0.45 * vStage.z) * 0.00022, 0.2, breeze * 0.004)).x * exp(-down / 600.0);
      vec3 blue = lit * vec3(0.03, 0.2, 0.25) * exp(-down * vec3(0.006, 0.0016, 0.001)) * rays + vec3(0.002, 0.012, 0.02);
      gl_FragColor = vec4(developed(throughAir(blue, vStage)), 0.93);
      return;
    }
    float depth = -groundAt(km, vLineA.y).x;
    if (depth < -8.0) discard;
    vec4 broad = grainAt(vec3(vStage.xy * 0.00035, 0.6 + breeze * 0.0004));
    vec4 swell = grainAt(vec3(vStage.xy * 0.0019 + breeze * vec2(0.003, 0.0015), breeze * 0.004));
    vec4 waves = grainAt(vec3(vStage.xy * 0.011 - breeze * vec2(0.008, 0.012), breeze * 0.014));
    vec2 lean = swell.yz * 0.0019 * 16.0 * exp(-away / 24000.0) + waves.yz * 0.011 * 5.0 * exp(-away / 6000.0);
    lean *= 0.7 + 0.6 * smoothstep(-0.4, 0.4, broad.x);
    vec3 normal = normalize(vec3(-lean, 1.0));
    vec3 back = reflect(way, normal);
    back.z = abs(back.z);
    float bounce = 0.02 + 0.98 * pow(1.0 - max(dot(-way, normal), 0.0), 5.0);
    float metres = max(depth, 0.0) * (1.0 + 0.3 * broad.x);
    // Sand and reefs shine through where it is shallow.
    float reef = smoothstep(0.0, 0.5, grainAt(vec3(vStage.xy * 0.0012, 0.8)).x + 0.4 * swell.x);
    vec3 bed = mix(vec3(0.5, 0.45, 0.33), vec3(0.09, 0.11, 0.06), reef);
    vec3 water = lit * (bed * exp(-metres * vec3(0.085, 0.018, 0.012)) * 0.75 + vec3(0.004, 0.045, 0.062) * (1.0 - exp(-metres * 0.02)));
    vec3 light = mix(water, openSky(normalize(back + vec3(0.0, 0.0, 0.05))), min(bounce, 0.75));
    light += sunlight * 1.8 * pow(max(dot(back, sunWay), 0.0), 180.0) + sunlight * 0.12 * pow(max(dot(back, sunWay), 0.0), 14.0);
    // Waves break along the shore.
    float line = depth + 5.0 * swell.x + 3.0 * sin(breeze * 0.8 + 9.0 * broad.x + depth * 0.5);
    float foam = smoothstep(9.0, 2.0, abs(line - 3.0)) * smoothstep(-0.25, 0.3, waves.x + 0.4 * swell.x) * exp(-away / 30000.0);
    light = mix(light, lit * 0.75, 0.8 * foam);
    gl_FragColor = vec4(developed(throughAir(light, vStage)), smoothstep(-4.0, 3.0, depth));
  }
`;

/** Pieces of rock that one comes very near to. */
export const CLOSE_VERTEX = /* glsl */ `
  attribute vec4 bits;
  attribute float snow;
  uniform mat4 toStage;
  varying vec3 vStage;
  varying vec3 vHeld;
  varying vec3 vNormal;
  varying vec3 vFacing;
  varying vec4 vBits;
  varying float vSnow;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  ${CORNERS}
  void main() {
    vHeld = position;
    vFacing = normal;
    vBits = bits;
    vSnow = snow;
    vec4 seen = modelViewMatrix * vec4(position, 1.0);
    vStage = (toStage * seen).xyz;
    vNormal = mat3(toStage) * (normalMatrix * normal);
    linesAt(vStage.x * 0.001);
    gl_Position = projectionMatrix * seen;
    ${DEPTH_OUT}
  }
`;

export const CLOSE_FRAGMENT = /* glsl */ `
  varying vec3 vStage;
  varying vec3 vHeld;
  varying vec3 vNormal;
  varying vec3 vFacing;
  varying vec4 vBits;
  varying float vSnow;
  /** How large everything on it is, and from its own axes to those of the stage. */
  uniform float size;
  uniform mat3 turns;
  uniform float weathered;
  /** From 0 to 1, how much of it there is. From far away, it goes over into the wall. */
  uniform float there;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  ${HEAD}
  ${LIGHT}
  ${STONE}
  void main() {
    #include <logdepthbuf_fragment>
    float away = length(vStage - eye);
    float seen = away / size;
    vec3 at = vHeld / size;
    vec4 lumps = grainAt(at * 0.31);
    vec4 knobs = grainAt(at * 1.7) * exp(-seen / 60.0);
    vec4 grit = grainAt(at * 8.0) * exp(-seen / 14.0);
    vec4 dust = grainAt(at * 37.0) * exp(-seen / 4.0);
    vec3 from = rockAt(vStage.y * 0.001, vStage.z * 0.001);
    // The same as in the wall around it.
    vec3 held = vec3(vStage.x, from.xy * 1000.0);
    float wall = 0.6 * grainAt(vStage * 0.0005).x + 0.25 * grainAt(held * 0.0036).x;
    vec4 stone = stoneAt(from, vec3(wall, grainAt(held * 0.0036).x + grainAt(held * 0.021).x, grainAt(held * 0.15).x), away);
    if (vSnow < 0.0 && -vSnow > 0.55 + 0.75 * (lumps.x + 0.5 * knobs.x + 0.4 * grit.x)) discard;
    if (there < 1.0 && 0.5 + 0.9 * (lumps.x + 0.5 * knobs.x) > there * 1.7 - 0.35) discard;
    // Mud that settled summer after summer.
    float thin = grainAt(vec3(at.z * 3.1 + 0.12 * lumps.x, at.y * 0.12, 0.4)).x + 0.7 * grainAt(vec3(at.z * 13.0 + 0.2 * knobs.x, at.y * 0.3, 0.9)).x * exp(-seen / 18.0);
    stone.rgb *= 1.0 + 0.32 * thin + 0.3 * knobs.x + 0.26 * grit.x + 0.2 * dust.x;
    stone.rgb = mix(stone.rgb, vec3(0.125, 0.12, 0.115) * (1.0 + 0.5 * knobs.x + 0.4 * grit.x), weathered * (0.78 + 0.2 * lumps.x));
    // Rust has crept in along the cracks.
    stone.rgb = mix(stone.rgb, vec3(0.2, 0.1, 0.045), 0.55 * smoothstep(0.5, 0.2, vBits.w) * smoothstep(-0.1, 0.4, lumps.x + 0.4 * knobs.x));
    vec3 shell = mix(vec3(0.1, 0.062, 0.036), mix(vec3(0.54, 0.43, 0.3), vec3(0.66, 0.6, 0.5), weathered), clamp(vBits.y + 0.12 * knobs.x + 0.12 * grit.x, 0.0, 1.0));
    shell = mix(shell, vec3(0.34, 0.2, 0.11), 0.55 * smoothstep(-0.1, 0.5, lumps.x + 0.5 * knobs.x));
    vec3 colour = mix(stone.rgb, shell, vBits.x);

    vec3 bumps = knobs.yzw * vec3(0.026, 0.026, 0.045) * (1.0 - 0.85 * vBits.x) * (1.0 - 0.45 * weathered) + grit.yzw * 0.0068 + dust.yzw * 0.0028;
    float white = smoothstep(0.24, 0.66, vSnow + 0.3 * lumps.x + 0.22 * knobs.x + 0.12 * grit.x);
    vec4 waves = grainAt(vec3(at.x * 0.5 + at.y * 0.2, at.y * 1.6, 0.2));
    bumps = mix(bumps, vec3(0.1 * waves.y, 0.3 * waves.z, 0.0) * 0.22 + grit.yzw * 0.0035, white);
    vec3 facing = normalize(vFacing);
    vec3 normal = normalize(turns * normalize(facing - (bumps - facing * dot(bumps, facing))));
    colour = mix(colour, vec3(0.87, 0.89, 0.93), white);
    float open = vBits.w * (1.0 + 0.3 * knobs.x + 0.25 * grit.x);
    vec3 light = daylight(colour, normal, vBits.z, clamp(open, 0.08, 1.1));
    vec3 way = (vStage - eye) / away;
    float glance = pow(max(dot(reflect(way, normal), sunWay), 0.0), 24.0);
    // Old shells still shine a little, and snow glitters.
    light += sunlight * vBits.z * glance * (0.05 * vBits.x + 0.02);
    light += sunlight * vBits.z * white * step(0.985, fract(sin(dot(floor(vHeld * 160.0), vec3(12.99, 78.23, 37.7))) * 43758.5)) * 1.6 * exp(-away / 9.0);
    light += colour * white * 0.07 * sunlight;
    gl_FragColor = vec4(developed(throughAir(light, vStage)), 1.0);
  }
`;
