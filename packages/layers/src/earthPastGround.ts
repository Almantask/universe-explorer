import { BackSide, Color, CustomBlending, DataArrayTexture, DataTexture, LinearFilter, Matrix3, NearestFilter, OneFactor, OneMinusSrcAlphaFactor, RepeatWrapping, RGBAFormat, RGFormat, ShaderMaterial, Vector3, Vector4, type Data3DTexture } from 'three';
import { GRAIN } from './grainTexture';

/** Rocks from space that are on their way, or have hit not long ago, and storms: as many as the shader goes through. */
export const STRIKES = 12;
export const STORMS = 10;
/** When the splinters of the rock that ended the time of the dinosaurs come down on the far side, of the time that it shows for, and how their front slows down on the way. */
export const FRONT = 0.55;
export const FRONT_SLOWS = 0.8;

export const SHARED = (grains: Data3DTexture) => ({ eye: { value: new Vector3() }, light: { value: new Vector3(0, 0, 1) }, shown: { value: 0 }, share: { value: 0 }, grains: { value: grains } });
export const BLENDS = { transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

/** Light of its own, from dark red at 0.3 to white at 1, and what is brighter than the screen can be fades to white. */
export const GLOW = /* glsl */ `
  vec3 glowOf(float heat) {
    return vec3(4.4, 2.5, 1.8) * pow(vec3(max(heat, 0.0)), vec3(2.3, 4.3, 7.6));
  }
  vec3 softly(vec3 light) {
    return mix(light, 0.72 + 0.28 * (1.0 - exp((0.72 - light) / 0.28)), step(0.72, light));
  }
`;

/** Molten rock under a crust that tears: how hot it is at a place, for how much of it is molten and how far it has drifted. */
export const LAVA = /* glsl */ `
  /** From 0 to 1, whether lines of so many a length of 8 are wide enough to be seen. Too fine ones would all run together. */
  float clearAt(float wave, float pixel) {
    return smoothstep(0.7, 0.22, pixel * wave * 8.0);
  }
  /** A glowing line where a value passes zero. One that is thinner than a pixel is drawn as wide as that, and fainter instead. */
  float seamAt(float value, vec3 steep, float wide, float pixel) {
    float least = 0.8 * pixel * length(steep);
    float drawn = sqrt(wide * wide + least * least);
    return exp(-pow(value / drawn, 2.0)) * sqrt(wide / drawn);
  }
  float lavaAt(vec3 at, float molten, float drift) {
    float pixel = length(fwidth(at));
    vec4 slow = grainAt(at * 0.62 + vec3(0.0, 0.0, 0.011 * drift));
    // It is stirred, so its streams curl.
    vec3 bent = at + cross(at, slow.yzw) * 0.013;
    vec4 wide = grainAt(bent * 1.35 + 0.31 + vec3(0.017 * drift, 0.0, 0.0));
    bent += cross(at, wide.yzw) * 0.0035;
    vec4 near = grainAt(bent * 3.6 - vec3(0.0, 0.03 * drift, 0.0));
    vec4 fine = grainAt(bent * 11.7 + 0.6);
    float least = grainAt(bent * 47.0 + 0.2).x * clearAt(47.0, pixel);
    float rough = 0.5 * fine.x * clearAt(11.7, pixel) + 0.3 * least;
    // Seams between plates of crust: a few wide ones, and where it is hotter, more and finer ones.
    float warm = molten + 0.62 * slow.x + 0.34 * wide.x;
    float open_ = 0.016 + 0.075 * max(0.0, warm);
    float seams = seamAt(wide.x + 0.10 * rough, wide.yzw * 1.35, open_, pixel);
    seams = max(seams, 0.82 * seamAt(near.x + 0.16 * rough, near.yzw * 3.6, 0.8 * open_, pixel) * smoothstep(0.15, 0.7, warm));
    seams = max(seams, 0.62 * seamAt(fine.x + 0.2 * least, fine.yzw * 11.7, 0.7 * open_, pixel) * smoothstep(0.45, 0.95, warm) * clearAt(11.7, 0.5 * pixel));
    // Lakes of melt, with a skin that tears, and a dull glow through thin crust.
    float lakes = smoothstep(0.60, 0.80, warm + 0.34 * near.x + 0.16 * rough);
    float skin = 0.47 + 0.26 * near.x + 0.24 * rough + 0.10 * seams;
    float crusted = max(seams * (0.54 + 0.26 * molten), lakes * skin) + 0.16 * smoothstep(0.2, 0.9, warm) * (0.6 + 0.7 * near.x);
    // Where nothing has set yet, it is brighter where it wells up and darker where it sinks.
    float open = 0.55 + 0.24 * wide.x + 0.24 * near.x + 0.28 * rough - 0.14 * seamAt(near.x, near.yzw * 3.6, 0.05, pixel);
    return mix(crusted, open, smoothstep(0.55, 0.98, molten));
  }
`;

const BALL_VERTEX = /* glsl */ `
  varying vec3 place;
  varying vec3 lies;
  varying float hot;
  uniform highp sampler2DArray shapes;
  uniform mat3 plane;
  uniform float shaped, frame;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    place = position;
    hot = 0.0;
    float far = 1.0;
    // The blow that made the Moon bends the whole Earth.
    if (shaped > 0.0) {
      vec3 side = plane * position;
      vec2 on = vec2(atan(side.y, side.x) / 6.2831853 + 0.5, acos(clamp(side.z, -1.0, 1.0)) / 3.14159265);
      vec2 found = mix(texture(shapes, vec3(on, floor(frame))).rg, texture(shapes, vec3(on, floor(frame) + 1.0)).rg, fract(frame));
      far = mix(1.0, 0.6 + 1.2 * found.r, shaped);
      hot = found.g * shaped;
    }
    lies = position * far;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(lies, 1.0);
    #include <logdepthbuf_vertex>
  }
`;

const blank = (): DataTexture => {
  const texture = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, RGBAFormat);
  Object.assign(texture, { minFilter: NearestFilter, magFilter: NearestFilter, needsUpdate: true });
  return texture;
};
export const blankShapes = (): DataArrayTexture => {
  const texture = new DataArrayTexture(new Uint8Array([85, 0]), 1, 1, 1);
  Object.assign(texture, { format: RGFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return texture;
};

/** The whole surface, with the clouds over it. `looks` are the names of what is worked out for the moment alone. */
export function groundMaterial(grains: Data3DTexture, looks: readonly string[]): ShaderMaterial {
  const numbers = Object.fromEntries([...looks, 'mapped', 'on', 'reach', 'struck', 'thick', 'shaped', 'frame', 'pictured'].map((name) => [name, { value: 0 }]));
  return new ShaderMaterial({
    ...BLENDS,
    uniforms: {
      ...SHARED(grains),
      ...numbers,
      before: { value: blank() },
      after: { value: blank() },
      moves: { value: blank() },
      picture: { value: blank() },
      shapes: { value: blankShapes() },
      plane: { value: new Matrix3() },
      levels: { value: new Vector3(154, 9000, 7500) },
      crater: { value: new Vector3(0, 1, 0) },
      traps: { value: new Vector3(0, 1, 0) },
      tint: { value: new Color() },
      strikes: { value: Array.from({ length: STRIKES }, () => new Vector4(0, 0, 1, 0)) },
      struckSince: { value: new Float32Array(STRIKES).fill(-1) },
      storms: { value: Array.from({ length: STORMS }, () => new Vector4(0, 0, 1, 0)) },
      stormSpin: { value: new Float32Array(STORMS) },
    },
    vertexShader: BALL_VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 place;
      varying vec3 lies;
      varying float hot;
      uniform vec3 eye, light, levels, crater, traps, tint;
      uniform float shown, share, mapped, on, reach, struck, thick, shaped, pictured;
      uniform float molten, filled, steam, haze, greenSea, rust, plants, iceNorth, iceSouth, tide, rain, lava, fires;
      uniform sampler2D before, after, moves, picture;
      uniform vec4 strikes[${STRIKES}], storms[${STORMS}];
      uniform float struckSince[${STRIKES}], stormSpin[${STORMS}];
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${GRAIN}
      ${GLOW}
      ${LAVA}

      vec2 onMap(vec3 at) {
        return vec2(atan(at.y, at.x) / 6.2831853 + 0.5, acos(clamp(at.z, -1.0, 1.0)) / 3.14159265);
      }
      /** How high the ground is, as a byte: both maps are carried along by what moves there. */
      float byteAt(vec3 at, vec3 moved) {
        float then = textureLod(before, onMap(normalize(at - moved * on)), 0.0).r;
        float later = textureLod(after, onMap(normalize(at + moved * (1.0 - on))), 0.0).r;
        return 255.0 * mix(then, later, on);
      }
      float metres(float byte) {
        float from = byte - levels.x;
        float low = (from + 0.5) / (0.5 - levels.x);
        float high = max(0.0, from - 0.5) / (254.5 - levels.x);
        return from < 0.0 ? -levels.y * low * low : levels.z * high * high;
      }
      float bump(float value, float middle, float wide) {
        float off = (value - middle) / wide;
        return exp(-off * off);
      }

      /** Where the air at a place would be without the storms, which wind it up, and how much more cloud there is in them. */
      vec4 windAt(vec3 at) {
        float s = sin(share * 4.0), c = cos(share * 4.0);
        vec3 air = vec3(c * at.x + s * at.y, c * at.y - s * at.x, at.z);
        float more = 0.0;
        for (int i = 0; i < ${STORMS}; i++) {
          vec3 middle = storms[i].xyz;
          float wide = storms[i].w;
          float far = length(air - middle) / max(wide, 0.001);
          if (far < 1.0) {
            float in_ = 1.0 - far;
            float angle = stormSpin[i] * in_ * in_ * (1.0 + 1.6 * in_);
            air = air * cos(angle) + cross(middle, air) * sin(angle) + middle * dot(middle, air) * (1.0 - cos(angle));
            // Bands of cloud around a small eye.
            more += min(1.0, abs(stormSpin[i]) * 0.28) * (0.75 * in_ * smoothstep(0.03, 0.09, far) - 0.9 * smoothstep(0.075, 0.03, far));
          }
        }
        return vec4(air, more);
      }
      /** How thick clouds are, before what belongs to the latitude. */
      float cloudAt(vec3 air, bool rough, out vec3 way) {
        vec4 slow = grainAt(air * 0.42 + vec3(0.0, 0.0, share * 0.35));
        vec3 pull = cross(air, slow.yzw) * 0.0042;
        vec4 wide = grainAt((air + pull) * vec3(0.72, 0.72, 1.05) + 0.4 - vec3(0.0, 0.0, share * 0.5));
        pull += cross(air, wide.yzw) * 0.0008;
        vec4 near = grainAt((air + 0.7 * pull) * 2.7 + 0.13);
        float cloud = 0.55 * wide.x + 0.33 * near.x + 0.25 * slow.x;
        way = near.yzw * 0.33 * 2.7;
        if (rough) {
          vec4 fine = grainAt((air + 0.45 * pull) * vec3(8.3, 8.3, 9.9) + 0.7);
          vec4 small = grainAt((air + 0.45 * pull) * 23.0 + 0.2);
          vec4 least = grainAt((air + 0.4 * pull) * 67.0 + 0.9);
          // Heaps where air rises: round on top, with narrow gaps between them.
          float heaps = 1.0 - 2.2 * abs(small.x);
          cloud += 0.27 * fine.x + 0.13 * heaps + 0.10 * least.x - 0.05;
          way += 0.55 * (fine.yzw * 0.27 * 8.3 - sign(small.x) * small.yzw * 0.10 * 23.0 + least.yzw * 0.05 * 67.0);
        }
        return cloud;
      }

      void main() {
        #include <logdepthbuf_fragment>
        vec3 at = normalize(place);
        vec3 look = normalize(eye - lies);
        vec3 east = normalize(vec3(-at.y, at.x, 1e-5));
        vec3 north = cross(at, east);
        vec4 carried = textureLod(moves, onMap(at), 0.0);
        vec3 moved = (carried.xyz * 255.0 - 128.0) / 127.0 * reach;
        float wet = carried.a;
        float latitude = degrees(asin(clamp(at.z, -1.0, 1.0)));
        float far = abs(latitude);

        // Ground moves with its plate, and its smaller hills with it.
        vec3 rides = normalize(at - moved * on);
        vec4 broad = grainAt(rides * 2.1 + 0.2);
        vec4 bay = grainAt(rides * 9.3 + 0.5);
        // The maps are smooth, and coasts are not.
        vec3 torn = (broad.yzw * 0.00028 + bay.yzw * 0.00017) * (1.0 - pictured);
        vec3 onCoast = normalize(at + torn);
        float height = mapped > 0.5 ? metres(byteAt(onCoast, moved)) : -4000.0;
        // How steep it is, over some 40 kilometres each way.
        const float APART = 0.0062;
        vec3 steep = vec3(0.0);
        if (mapped > 0.5) {
          steep = (east * (metres(byteAt(normalize(onCoast + east * APART), moved)) - metres(byteAt(normalize(onCoast - east * APART), moved)))
            + north * (metres(byteAt(normalize(onCoast + north * APART), moved)) - metres(byteAt(normalize(onCoast - north * APART), moved)))) / (2.0 * APART * 6371000.0);
        }

        // Before all of the sea had rained down, only the lowest places were under water.
        float level = mix(-7000.0, tide, filled);
        float above = height - level;
        // Mountains are ridges with valleys worn into them, and plains only roll.
        float rugged = clamp(smoothstep(250.0, 1900.0, height) + 34.0 * length(steep) * step(0.0, height), 0.0, 1.0);
        float hills = 0.0;
        vec3 tilt = vec3(0.0);
        float size = 1.0, wave = 3.1;
        for (int i = 0; i < 4; i++) {
          vec4 found = grainAt(rides * wave + 0.37 * float(i));
          float ridge = mix(1.0, found.x > 0.0 ? -1.9 : 1.9, rugged);
          float kept = size / (1.0 + 0.0011 * dot(tilt, tilt));
          hills += kept * mix(found.x, 0.55 - 1.9 * abs(found.x), rugged);
          tilt += kept * ridge * found.yzw * wave;
          size *= 0.43;
          wave *= 4.17;
        }
        tilt -= at * dot(at, tilt);
        float rough = mix(70.0, 1150.0, rugged);
        // Small hills must not throw islands all over the sea, nor lakes over the plains.
        float shore = above + hills * mix(26.0, rough, smoothstep(40.0, 900.0, above)) * smoothstep(-900.0, -20.0, above);
        float land = smoothstep(-9.0, 9.0, shore);
        float high = max(0.0, height + hills * rough * smoothstep(100.0, 900.0, height));

        vec3 slope = steep * mix(5.0, 21.0, land) + tilt * (rough / 6371000.0) * mix(3.0, 30.0, land);
        slope /= 1.0 + 0.62 * length(slope);

        float daylight = dot(at, light);
        float grain = clamp(0.5 + 0.55 * grainAt(rides * 31.0 + 0.8).x + 0.35 * bay.x, 0.0, 1.0);
        float patchy = broad.x;

        // --- Land ---
        // Bare rock: dark and grey at first, and red once there was oxygen. Its layers show where it is worn.
        float layers = 0.5 + 0.5 * sin(high * 0.005 + 5.0 * bay.x + 6.0 * patchy);
        vec3 rock = mix(vec3(0.045, 0.043, 0.045), vec3(0.17, 0.158, 0.145), clamp(0.75 * grain + 0.35 * layers - 0.1 + 0.3 * patchy, 0.0, 1.0));
        rock = mix(rock, mix(vec3(0.105, 0.042, 0.022), vec3(0.34, 0.165, 0.085), clamp(0.6 * grain + 0.4 * layers + 0.35 * patchy, 0.0, 1.0)), rust * (0.72 + 0.28 * patchy));
        rock = mix(rock, vec3(0.21, 0.175, 0.145) * (0.75 + 0.5 * grain), smoothstep(1100.0, 3400.0, high) * rust);
        // Old lava is darker, and worn sand between the hills paler.
        float realm = grainAt(rides * 0.95 + 0.33).x + 0.45 * bay.x + 0.25 * patchy;
        rock *= mix(0.50, 1.0, smoothstep(-0.42, -0.08, realm));
        rock = mix(rock, mix(vec3(0.150, 0.140, 0.128), vec3(0.440, 0.265, 0.150), rust), 0.62 * smoothstep(0.10, 0.50, realm + 0.20 * (grain - 0.5)) * (1.0 - rugged));
        // Plants, where there is rain. Air sinks and dries out some 25 degrees from the equator, and far from the sea.
        float belt = max(0.0, far + 9.0 * patchy + 5.0 * bay.x);
        float dry = bump(belt, 24.0, 11.0) + 0.70 - 1.75 * wet + 0.26 * patchy + 0.09 * bay.x + 0.16 * (grain - 0.5) + 0.10 * hills * (1.0 - rugged);
        dry = clamp(dry, 0.0, 1.0) * (smoothstep(1.0, 17.0, belt) * 0.8 + 0.2);
        float cool = far + high * 0.0065 + 5.0 * patchy;
        vec3 green = mix(vec3(0.014, 0.043, 0.010), vec3(0.036, 0.060, 0.016), smoothstep(10.0, 36.0, far));
        green = mix(green, vec3(0.095, 0.100, 0.034), smoothstep(0.10, 0.42, dry + 0.08 * bay.x));
        green = mix(green, vec3(0.215, 0.170, 0.085), smoothstep(0.38, 0.72, dry));
        // Dark forests of the north, then moss and stones.
        green = mix(green, mix(vec3(0.016, 0.034, 0.014), vec3(0.055, 0.062, 0.026), smoothstep(0.1, 0.5, grain - 0.5 * bay.x)), smoothstep(46.0, 58.0, cool) * (1.0 - smoothstep(0.3, 0.6, dry)));
        green = mix(green, mix(vec3(0.075, 0.066, 0.040), vec3(0.150, 0.130, 0.092), grain), smoothstep(64.0, 73.0, cool));
        // Valleys are greener than ridges.
        green *= 0.80 + 0.5 * grain - 0.25 * hills * rugged;
        float grows = plants * (1.0 - smoothstep(0.45, 0.96, dry)) * (1.0 - smoothstep(2300.0, 4200.0, high + 18.0 * far));
        // Dunes in rows, and dark stone between them.
        float dune = 0.5 + 0.5 * sin(70.0 * dot(rides, normalize(vec3(0.3, 0.5, 0.8))) + 9.0 * patchy + 4.0 * bay.x);
        vec3 sand = mix(vec3(0.42, 0.275, 0.150), vec3(0.66, 0.485, 0.290), clamp(0.5 + 0.9 * patchy + 0.25 * dune + 0.3 * bay.x, 0.0, 1.0));
        sand = mix(sand, vec3(0.36, 0.145, 0.060), 0.65 * smoothstep(0.05, 0.6, grainAt(rides * 0.9 + 0.61).x));
        sand = mix(rock, sand, (0.25 + 0.6 * plants) * smoothstep(0.50, 0.88, dry) * (0.72 + 0.28 * smoothstep(-0.5, 0.3, 0.5 * bay.x + 1.6 * patchy + 1.2 * (grain - 0.5))) * rust * (1.0 - 0.7 * rugged));
        vec3 ground = mix(sand, green, grows);
        // Rivers gather in the lowest folds of wet plains.
        float river = bump(grainAt(rides * 6.1 + 0.043 * bay.yzw * 0.12 + 0.9).x + 0.05 * grain, 0.0, 0.022) * (1.0 - smoothstep(250.0, 900.0, high)) * smoothstep(0.62, 0.30, dry) * smoothstep(15.0, 120.0, above);
        ground = mix(ground, mix(ground * 0.6, vec3(0.030, 0.052, 0.050), 0.6), river * 0.8 * (1.0 - smoothstep(50.0, 60.0, cool)) * filled);
        // Beaches and shallows are brighter.
        ground = mix(ground, ground + vec3(0.07, 0.055, 0.03), bump(shore, 12.0, 26.0) * (1.0 - grows * 0.6));

        // --- Sea ---
        float depth = max(0.0, -shore);
        float shallow = exp(-depth / 210.0);
        float swirl = grainAt(rides * 3.3 + cross(at, broad.yzw) * 0.012 + vec3(share * 0.3)).x;
        vec3 water = mix(vec3(0.0045, 0.018, 0.058), vec3(0.008, 0.044, 0.105), exp(-depth / 2600.0) + 0.10 * swirl);
        water = mix(water, vec3(0.016, 0.125, 0.170), shallow);
        water = mix(water, vec3(0.090, 0.300, 0.290), exp(-depth / 38.0) * 0.65);
        // Tiny plants drift where cold water wells up.
        water += vec3(0.0, 0.020, 0.008) * smoothstep(0.05, 0.6, swirl + 0.4 * bay.x) * smoothstep(28.0, 55.0, far) * clamp(rust, 0.0, 1.0);
        vec3 greener = mix(vec3(0.006, 0.058, 0.040), vec3(0.060, 0.230, 0.125), shallow) * (1.0 + 0.5 * swirl);
        water = mix(water, greener, 0.88 * greenSea);
        // The floor shows through a little: ridges, trenches and the feet of continents.
        water *= 1.0 + clamp(-11.0 * dot(slope, light), -0.45, 0.6) * exp(-depth / 5500.0);

        vec3 color = mix(water, ground, land);

        // --- What satellites saw, for the last few million years ---
        if (pictured > 0.0) {
          float blur = log2(max(1.0, 0.16 * float(textureSize(picture, 0).x) * length(fwidth(at))));
          vec3 seenNow = textureLod(picture, onMap(normalize(at + moved * (1.0 - on))), blur).rgb;
          seenNow = pow(seenNow, vec3(2.2));
          float greenest = smoothstep(0.0, 0.05, seenNow.g - 0.55 * (seenNow.r + seenNow.b));
          // What it has under water is drawn far too blue, and it has the ice of only one day.
          float white = smoothstep(0.30, 0.62, min(seenNow.r, min(seenNow.g, seenNow.b))) * smoothstep(50.0, 60.0, far);
          vec3 photo = mix(seenNow * (1.12 + 0.35 * greenest), ground, white);
          photo *= 0.86 + 0.32 * grain;
          color = mix(color, photo, pictured * land);
          vec3 floor_ = seenNow * vec3(0.9, 0.95, 0.72) + vec3(0.003, 0.012, 0.022);
          color = mix(color, mix(water, floor_, 0.62), pictured * (1.0 - land));
        }

        // --- Ice ---
        // It reaches further where it snows more, and up on mountains. The sea freezes only nearer to the poles.
        float edge = latitude > 0.0 ? iceNorth : iceSouth;
        float ragged = 7.0 * patchy + 4.0 * bay.x + 3.0 * (grain - 0.5);
        float ice = smoothstep(-1.2, 1.2, far + 3.0 * smoothstep(12.0, 0.0, edge) + ragged * smoothstep(0.0, 12.0, edge) - edge - mix(mix(9.0, 0.0, smoothstep(20.0, 0.0, edge)), (0.45 - wet) * 12.0 * smoothstep(0.0, 20.0, edge) - high * 0.0045, land));
        ice *= step(edge, 89.0);
        // Snow on mountains whenever it was not too warm, and in valleys last.
        float snow = land * smoothstep(-500.0, 900.0, high - mix(5000.0, 1000.0, smoothstep(10.0, 68.0, far)) - (edge > 89.0 ? 1500.0 : 0.0) - 1300.0 * dry + 500.0 * (grain - 0.5) + 420.0 * hills) * filled * (1.0 - 0.9 * pictured);
        // Floes with dark water between them, and rivers of ice with cracks across.
        float pixel = length(fwidth(at));
        float floes = bump(bay.x + 0.25 * (grain - 0.5), 0.0, 0.035) * clearAt(9.3, pixel) + 0.7 * bump(grainAt(rides * 23.0 + 0.1).x, 0.0, 0.05) * clearAt(23.0, 1.5 * pixel);
        float leads = (1.0 - land) * clamp(floes, 0.0, 1.0) * mix(0.30, 0.85, smoothstep(9.0, 0.0, far - edge)) * smoothstep(0.0, 6.0, edge);
        vec3 frozen = mix(vec3(0.56, 0.68, 0.78), vec3(0.80, 0.86, 0.91), clamp(0.45 + 0.45 * land + 0.5 * bay.x + 0.3 * (grain - 0.5), 0.0, 1.0));
        frozen = mix(frozen, vec3(0.24, 0.44, 0.58), 0.55 * clamp(floes, 0.0, 1.0) * (1.0 - land * 0.6));
        // Dust from volcanoes lies on it in bands.
        frozen = mix(frozen, vec3(0.42, 0.36, 0.30), 0.30 * smoothstep(0.15, 0.6, patchy + 0.3 * bay.x) * step(edge, 30.0));
        color = mix(color, frozen, ice * (1.0 - leads));
        color = mix(color, vec3(0.83, 0.87, 0.92), snow * (1.0 - ice) * 0.92);
        ice = max(ice * (1.0 - leads), snow);
        slope *= 1.0 - 0.45 * ice;

        // --- Light ---
        vec3 upright = normalize(at - slope * mix(0.12, 1.0, max(land, ice * 0.5)));
        float day = smoothstep(-0.10, 0.30, daylight);
        float bright = mix(max(0.0, dot(upright, light)), max(0.0, daylight), 0.22);
        vec3 sunlight = mix(vec3(1.0, 0.46, 0.20), vec3(1.0, 0.97, 0.92), smoothstep(-0.05, 0.38, daylight));
        // Light that comes from the whole sky, less of it down in valleys.
        vec3 skylight = mix(vec3(0.035, 0.05, 0.08), vec3(0.05), step(thick, 0.02)) * smoothstep(-0.18, 0.4, daylight) * (1.0 + 0.4 * hills * rugged);

        // Clouds, which nobody can know, and the shadows they throw. They leave enough open to see the land.
        vec4 wind = windAt(at);
        vec3 way;
        wind.w *= 1.0 - 0.6 * land;
        float cloud = cloudAt(wind.xyz, true, way) + wind.w;
        // Rain near the equator and where storms pass, and clear sky between.
        float often = 0.34 * bump(latitude, 6.0, 9.0) + 0.30 * smoothstep(34.0, 56.0, far) - 0.30 * bump(far, 23.0, 10.0) - 0.08 * land;
        float open = mix(0.17 - 0.52 * often, -0.95, smoothstep(0.22, 0.9, steam));
        float cover = smoothstep(open, open + 0.50, cloud) * filled;
        cover = max(cover, smoothstep(0.45, 0.95, steam) * (0.86 + 0.14 * smoothstep(-0.4, 0.3, cloud)));
        cover *= steam > 0.21 ? 1.0 : 0.94;
        float shaded = 0.0;
        if (molten < 0.3 && filled > 0.0) {
          vec3 unused;
          vec3 above_ = normalize(at + (light - at * daylight) * 0.016);
          vec4 wind2 = windAt(above_);
          shaded = smoothstep(open, open + 0.5, cloudAt(wind2.xyz, false, unused) + wind2.w) * filled * smoothstep(0.05, 0.4, daylight);
        }

        vec3 seen = color * (1.62 * bright * day * sunlight * (1.0 - 0.62 * shaded) + skylight);
        // The Sun on water: a wide shine where it is rough, a small bright one where it is calm, and the sky at a slant.
        float sea = (1.0 - land) * (1.0 - ice) * filled;
        if (sea > 0.0) {
          vec3 ripple = normalize(at + 0.0016 * grainAt(rides * 27.0 + share).yzw);
          float shine = max(0.0, dot(normalize(light + look), ripple));
          float calm = 0.65 + 0.5 * swirl;
          seen += sea * sunlight * (0.16 * pow(shine, 38.0) + 0.55 * calm * pow(shine, 420.0)) * smoothstep(0.0, 0.2, daylight) * (1.0 - 0.8 * shaded);
          float edgeOn = pow(1.0 - max(0.0, dot(at, look)), 5.0);
          seen += sea * mix(vec3(0.20, 0.36, 0.62), tint, 0.5) * 0.55 * edgeOn * max(0.0, daylight);
        }

        // --- Fire ---
        float drift = share * 60.0;
        // Volcanoes, where the crust is thin.
        if (fires > 0.0) {
          float line = bump(grainAt(rides * 1.7 + 0.77).x + 0.12 * bay.x, 0.0, 0.10);
          float vent = smoothstep(0.62 - 0.16 * fires, 0.80 - 0.16 * fires, grainAt(rides * 19.0 + 0.3).x) * line * smoothstep(-2600.0, 200.0, above);
          seen = mix(seen, vec3(0.012), 0.75 * vent * min(1.0, 2.0 * fires));
          seen += glowOf(vent * (0.55 + 0.3 * fires) * (0.86 + 0.14 * sin(share * 700.0 + 30.0 * patchy))) * min(1.0, 3.0 * fires);
        }
        // Molten rock shines by itself, through the cracks of a dark crust.
        if (molten > 0.0 || hot > 0.0) {
          float melt = max(molten, hot);
          float heat = lavaAt(at, melt, drift);
          float relief = 0.25 + 1.5 * max(0.0, dot(normalize(at - 0.022 * bay.yzw - 0.010 * tilt / 31.0), light));
          vec3 crust = mix(vec3(0.014, 0.012, 0.013), vec3(0.062, 0.050, 0.046), grain) * relief;
          seen = mix(seen, crust, max(clamp(melt * 1.6, 0.0, 1.0), 1.0 - filled));
          heat += hot * hot * (0.27 + 0.16 * bay.x + 0.14 * patchy);
          seen += glowOf(heat) * smoothstep(0.0, 0.10, melt);
        }

        // Rocks from space: a flash, a ring that runs over the ground, rays of glowing splinters, and a lake of melt that crusts over.
        float plume = 0.0;
        if (rain > 0.0) {
          for (int i = 0; i < ${STRIKES}; i++) {
            float since = struckSince[i];
            float wide = strikes[i].w;
            if (since < 0.0 || wide <= 0.0) continue;
            vec3 off = at - strikes[i].xyz;
            float away = length(off) / wide;
            if (away > 9.0) continue;
            vec3 towards = normalize(off + 1e-5);
            float which = 0.17 * float(i);
            float lobes = grainAt(towards * 0.55 + which).x;
            float teeth = grainAt(towards * 2.3 + which).x;
            float worn = away * (1.0 + 0.22 * lobes + 0.035 * teeth + 0.09 * bay.x);
            float gone = 1.0 - smoothstep(0.62, 1.0, since);
            // The sea closes over the hole at once, and boils.
            float sunk = filled * (1.0 - land);
            float stays = gone * mix(1.0, smoothstep(0.30, 0.10, since), sunk);
            float lit_ = 0.25 + 1.6 * max(0.0, daylight);
            // What was thrown out lies around it in rays, dark on what glows.
            float rays = smoothstep(-0.25, 0.45, teeth + 0.6 * lobes) * smoothstep(3.6, 1.0, away);
            seen = mix(seen, vec3(0.040, 0.032, 0.029) * lit_ * (0.6 + 0.8 * grain), stays * smoothstep(0.0, 0.10, since) * max(0.92 * smoothstep(1.35, 1.0, worn), 0.72 * rays));
            // The walls step down, and catch the light on the side that faces it.
            float wall = bump(worn, 1.06, 0.10) - 0.8 * bump(worn, 0.92, 0.07) + 0.35 * bump(worn, 0.80, 0.04);
            seen += vec3(0.20, 0.155, 0.125) * max(-0.12, wall * dot(towards, light) * -1.3) * stays * smoothstep(-0.1, 0.3, daylight);
            float heat = 0.0;
            if (worn < 1.2) {
              // It sets from its shore inwards.
              float melt = clamp(1.08 - 0.95 * since - 0.42 * worn * worn * smoothstep(0.0, 0.3, since), 0.0, 1.0);
              heat = (lavaAt(at * 2.7 + which, melt, drift) + 0.16 * exp(-since * 7.0) * (1.4 - worn)) * smoothstep(1.05, 0.84, worn);
              heat = max(heat, 0.62 * bump(worn, 0.99, 0.05) * exp(-since * 3.5));
            }
            float streaks = smoothstep(0.05, 0.6, teeth + 0.5 * lobes + 0.5 * (grain - 0.5)) * exp(-0.55 * away) * smoothstep(0.95, 1.2, worn);
            heat = max(heat, 1.15 * streaks * exp(-since * 4.0));
            seen += glowOf(heat) * stays;
            // The shock runs through the melt, and as a wave through the sea.
            float front = 1.0 + 6.5 * pow(since, 0.6);
            float ran = away * (1.0 + 0.10 * lobes);
            float ring = smoothstep(front + 0.20, front, ran) * smoothstep(front - 0.7 - 2.0 * since, front, ran) * exp(-since * 8.0);
            seen += mix(glowOf(0.66) * (0.5 + 0.9 * bay.x + 0.6 * grain), vec3(0.55, 0.62, 0.68) * max(0.0, daylight) * exp(-since * 7.0), sunk) * ring;
            seen += vec3(1.0, 0.74, 0.44) * 3.2 * exp(-away * away * 0.60) * exp(-since * 26.0);
            float puffs = 1.4 + 5.2 * sqrt(since);
            plume = max(plume, sunk * smoothstep(puffs, 0.0, away * (1.0 + 0.25 * lobes)) * smoothstep(0.01, 0.08, since) * (1.0 - smoothstep(0.30, 0.95, since)));
          }
        }

        // The lava that flowed over Siberia, out of long cracks, under a pall of smoke.
        if (lava > 0.0) {
          float near = smoothstep(0.30, 0.10, length(at - traps) + 0.10 * bay.x + 0.06 * (grain - 0.5));
          seen = mix(seen, vec3(0.016, 0.014, 0.014) * (0.4 + max(0.0, daylight)), 0.88 * near * lava * land);
          seen += glowOf(lavaAt(rides * 2.6, 0.50, share * 90.0)) * near * lava * land;
          float smoke = smoothstep(0.75, 0.05, length(at - traps - north * 0.05 - east * 0.16) + 0.30 * cloud);
          seen = mix(seen, vec3(0.13, 0.105, 0.085) * (0.1 + max(0.0, daylight)), 0.55 * smoke * lava);
          seen *= 1.0 - 0.22 * lava;
        }

        // --- Clouds ---
        vec3 bumps = normalize(at - 0.055 * (way - at * dot(at, way)));
        float lit = mix(max(0.0, dot(bumps, light)), max(0.0, daylight), 0.45);
        vec3 clouds = mix(vec3(0.70, 0.72, 0.76), vec3(0.96), smoothstep(open + 0.05, open + 0.8, cloud)) * (1.22 * lit * day * sunlight + 1.5 * skylight + 0.012);
        cover = max(cover, 0.96 * smoothstep(0.22, 0.70, plume * (1.0 + 0.55 * cloud) + 0.16 * plume * bay.x));
        // Those of steam are dirty, and glow from what is below.
        clouds = mix(clouds, clouds * vec3(0.92, 0.84, 0.76) * (0.72 + 0.5 * smoothstep(-0.6, 0.6, cloud)), smoothstep(0.3, 0.8, steam));
        clouds += glowOf(0.62 * clamp(molten * 1.7, 0.0, 1.0) * smoothstep(0.35, -0.55, cloud)) * 0.5;
        // Lightning in them, here and there.
        float bolt = step(0.4, steam) * smoothstep(0.62, 0.8, grainAt(vec3(floor(share * 1400.0) * 0.137) + at * 1.3).x) * smoothstep(-0.2, 0.4, cloud);
        clouds += vec3(0.42, 0.46, 0.62) * bolt * 0.35;
        seen = mix(seen, clouds, clamp(cover, 0.0, 1.0) * (1.0 - 0.85 * smoothstep(0.12, 0.45, molten)) * (1.0 - shaped));

        // --- The rock that ended the time of the dinosaurs ---
        // A flash, glowing splinters that rain down ever farther away and set forests on fire, and then dark dust.
        if (struck >= 0.0 && struck < 1.0) {
          float along_ = dot(at, crater);
          float away = acos(clamp(along_, -1.0, 1.0));
          vec3 off = normalize(at - crater * along_ + 1e-5);
          float rays = grainAt(off * 0.9 + 0.3).x;
          float spread = 3.3 * pow(min(1.0, struck / ${FRONT.toFixed(2)}), ${FRONT_SLOWS.toFixed(2)});
          // Winds stretch the dust into bands and stir them.
          vec4 slow = grainAt(wind.xyz * vec3(0.8, 0.8, 1.6) + 0.4);
          vec3 stirred = wind.xyz + cross(at, slow.yzw) * 0.020;
          vec4 bands = grainAt(stirred * vec3(1.9, 1.9, 5.2) + 0.1);
          float fine = grainAt(stirred * vec3(7.0, 7.0, 15.0) + 0.7).x;
          float churn = 0.7 * slow.x + 0.6 * bands.x + 0.35 * fine;
          float reached = 3.6 * pow(min(1.0, struck / 0.62), 1.15);
          float thickest = smoothstep(reached + 0.05, reached - 0.75, away + 0.35 * churn - 0.30 * rays);
          // It thins out where there is least of it first.
          float dust = thickest * smoothstep(1.02, 0.62, struck + 0.16 * churn);
          vec3 lifted = normalize(at - 0.020 * (bands.yzw - at * dot(at, bands.yzw)));
          vec3 pall = mix(vec3(0.020, 0.014, 0.011), vec3(0.135, 0.092, 0.062), smoothstep(-0.55, 0.65, churn)) * (0.05 + 1.35 * max(0.0, dot(lifted, light)) * smoothstep(-0.05, 0.3, daylight));

          // The hole: a pool of melt, and rays of what was thrown out of it.
          float pool = away / 0.052 * (1.0 + 0.25 * rays + 0.15 * bay.x);
          seen = mix(seen, vec3(0.045, 0.036, 0.030) * (0.3 + max(0.0, daylight)), smoothstep(0.0, 0.03, struck) * smoothstep(1.0, 0.8, struck) * max(smoothstep(1.7, 1.1, pool), 0.75 * smoothstep(0.0, 0.5, rays) * smoothstep(5.5, 1.0, pool)));
          if (pool < 1.3) seen += smoothstep(0.90, 0.60, struck) * glowOf((lavaAt(at * 3.1, clamp(1.15 - 1.5 * struck, 0.0, 1.0), share * 60.0) + 0.2 * exp(-struck * 12.0)) * smoothstep(1.12, 0.86, pool));
          // Walls of water run over the sea.
          float wave = 1.15 * pow(struck, 0.62);
          float swell = (bump(away, wave, 0.010) + 0.6 * bump(away, wave - 0.035, 0.008) + 0.35 * bump(away, wave - 0.065, 0.008)) * (1.0 - land) * smoothstep(0.30, 0.10, struck);
          seen += vec3(0.42, 0.50, 0.54) * swell * (0.7 + 0.6 * bay.x) * max(0.0, daylight);
          // Forests burn wherever splinters came down.
          float burns = smoothstep(0.36, 0.62, grainAt(rides * 17.0 + 0.45).x + 0.30 * bay.x) * smoothstep(0.1, 0.5, grows) * land * smoothstep(0.05, 0.35, spread - away) * smoothstep(0.80, 0.45, struck);
          seen = mix(seen, pall, (0.97 - 0.30 * burns) * dust);
          seen += glowOf(0.60 * burns * (0.75 + 0.5 * grain)) * (1.0 - 0.45 * dust);
          // The splinters glow as they fall back through the air, and heat it for a while.
          float streaks = grainAt(off * 3.4 + at * 0.5).x + 0.6 * grainAt(off * 9.0 + at * 1.1).x + 0.4 * (grain - 0.5);
          float behind = spread - away;
          float front = smoothstep(-0.05 - 0.10 * struck, 0.02, behind + 0.07 * streaks) * exp(-max(0.0, behind) * mix(9.0, 3.6, struck));
          front *= smoothstep(${(1.12 * FRONT).toFixed(2)}, ${(0.75 * FRONT).toFixed(2)}, struck) * smoothstep(0.0, 0.02, struck);
          seen += glowOf(front * (0.74 + 0.22 * streaks + 0.10 * bay.x));
          seen += vec3(1.0, 0.80, 0.55) * 4.0 * exp(-struck * 30.0) * exp(-pow(away / (0.10 + 1.1 * struck), 2.0));
        }

        // --- Air in front of it, more of it towards the edge, red where the Sun sets ---
        float slant = 1.0 - max(0.0, dot(at, look));
        float air = thick * (0.055 + 0.62 * pow(slant, 2.8));
        float through = smoothstep(-0.16, 0.55, daylight);
        vec3 airlight = mix(tint * vec3(1.35, 0.62, 0.34), tint, smoothstep(-0.02, 0.36, daylight)) * (0.012 + 0.98 * through);
        seen = mix(seen, airlight * (molten > 0.4 ? 0.7 : 1.0), clamp(air, 0.0, 0.9) * (1.0 - 0.6 * hot));
        // Haze as on Titan, in bands.
        float bands = 0.80 + 0.26 * grainAt(vec3(at.xy * 0.35, at.z * 1.5) + share * 0.8).x + 0.10 * cloud;
        seen = mix(seen, vec3(0.80, 0.41, 0.12) * bands * (0.02 + 1.05 * smoothstep(-0.14, 0.75, daylight)), 0.96 * pow(haze, 1.4));

        gl_FragColor = vec4(softly(max(seen, 0.0)), 1.0) * shown;
        #include <colorspace_fragment>
      }
    `,
  });
}

/** The glow of the air around the edge: a thin bright layer, and a wide faint one above it. */
export function airMaterial(grains: Data3DTexture): ShaderMaterial {
  return new ShaderMaterial({
    ...BLENDS,
    depthWrite: false,
    side: BackSide,
    uniforms: { ...SHARED(grains), tint: { value: new Color() }, thick: { value: 0 }, own: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 place;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        place = position * 1.09;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 place;
      uniform vec3 eye, light, tint;
      uniform float shown, thick, own;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec3 ray = normalize(place - eye);
        // How near the line of sight comes to the ball, which is where most of the air on it is.
        vec3 nearest = eye - ray * dot(eye, ray);
        float height = (length(nearest) - 1.0) / 0.09;
        if (height > 1.0) discard;
        float glow = (0.95 * exp(-max(0.0, height) * 13.0) + 0.10 * exp(-max(0.0, height) * 4.2)) * (1.0 - smoothstep(0.7, 1.0, height)) * thick;
        float sun = dot(normalize(nearest), light);
        // Where the Sun is low its light is red, and the last of it is high up.
        vec3 color = mix(tint * vec3(1.6, 0.62, 0.30), tint, smoothstep(-0.12, 0.30, sun + 0.25 * height));
        float lit = max(own, 0.015 + smoothstep(-0.34, 0.42, sun));
        glow *= lit;
        gl_FragColor = vec4(color * glow, glow * 0.35) * shown;
        #include <colorspace_fragment>
      }
    `,
  });
}
