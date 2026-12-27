import { AU, EARTH_RADIUS, LIGHT_YEAR, locate, MEGAPARSEC, PARSEC, type CameraPose } from '@universe/engine';
import { SUN_RADIUS, type Exoplanet, type PlanetSystem, type StarRef } from '@universe/layers';
import { Vector3 } from 'three';
import type { Fact } from './facts';
import { number, say } from './language';
import type { Body, PlaceholderWorld } from './placeholder/world';
import { planetsOf, type Whereabouts } from './whereabouts';

const YEAR = 365.25;
const LIGHT_SPEED = 299_792_458;
/** Of Voyager 1, in metres per second. */
const VOYAGER = 17_000;
/** Of an airliner. */
const AIRLINER = 250;
/** Absolute magnitude of the Sun, and the temperature of its surface in kelvins. */
const SUN_MAGNITUDE = 4.83;
const SUN_KELVIN = 5772;
/** The faintest that the naked eye sees. */
const FAINTEST = 6;
/** Of the Milky Way, in parsecs across. */
const MILKY_WAY = 30_000;
/** How fast space grows, in km/s for each megaparsec, and how much of all there is is matter. Measured by the Planck satellite. */
const HUBBLE = 67.7;
const MATTER = 0.31;
/** Megaparsecs beyond which space grows so fast that light setting out there now never gets here. */
const EVENT_HORIZON = 5100;
/** Days that the planets need for their way round the Sun. */
const YEARS: Record<string, number> = { Mercury: 87.97, Venus: 224.7, Mars: 686.98, Jupiter: 4332.6, Saturn: 10_759, Neptune: 60_190, Ceres: 1682, Vesta: 1325.7, Bennu: 436.6 };

/** With no more digits than anybody wants to read. */
const rough = (value: number, digits = 2) => number(Number(value.toPrecision(digits)));

/** A large number in words, where that is shorter. */
export function large(value: number): string {
  if (value >= 1e12) return say('{0} trillion', rough(value / 1e12));
  if (value >= 1e9) return say('{0} billion', rough(value / 1e9));
  if (value >= 1e6) return say('{0} million', rough(value / 1e6));
  return rough(value);
}

/** What happened on Earth so many years ago. The first that is long enough ago counts. */
function meanwhile(years: number, now: number): string | null {
  const year = now - years;
  if (year > 1990) return year < now - 12 ? say('Lithuania was already independent again.') : null;
  if (year > 1969) return say('People had already walked on the Moon.');
  if (year > 1945) return say('The first computers and satellites were being built.');
  if (year > 1903) return say('Aeroplanes were still something new.');
  if (year > 1783) return say('Nobody had flown in an aeroplane yet.');
  if (year > 1700) return say('Nobody had flown yet, not even in a balloon.');
  if (year > 1610) return say('Telescopes were still something new.');
  if (year > 1492) return say('Nobody had looked at the sky through a telescope yet.');
  if (year > 1000) return say('It was the Middle Ages, and Europe did not know of America yet.');
  if (year > 500) return say('It was the early Middle Ages. Vilnius was not there yet.');
  if (year > -800) return say('It was the time of the ancient Greeks and Romans.');
  if (years < 5100) return say('Pharaohs ruled in Egypt.');
  if (years < 12_000) return say('People were learning to farm, and nobody could write yet.');
  if (years < 20_000) return say('Mammoths still roamed the Earth, and ice covered the north of Europe.');
  if (years < 40_000) return say('People were painting animals on the walls of caves.');
  if (years < 3e5) return say('There were still Neanderthals on the Earth.');
  if (years < 3e6) return say('There were no people like us yet, but their ancestors already made tools of stone.');
  if (years < 7e6) return say('Our ancestors were only learning to walk upright.');
  if (years < 6.6e7) return say('There were no people yet, and the dinosaurs were gone.');
  if (years < 2.3e8) return say('Dinosaurs lived on the Earth.');
  if (years < 4.2e8) return say('There were no dinosaurs yet, but plants and animals already lived on land.');
  if (years < 6e8) return say('Nearly all life on the Earth was still in the sea.');
  if (years < 3.7e9) return say('Nearly everything that lived on the Earth was too small to see.');
  if (years < 4.55e9) return say('The Earth was still young, and perhaps nothing lived on it yet.');
  return say('Neither the Sun nor the Earth was there yet.');
}

/** How long the light has been on its way from somewhere so many megaparsecs away, in years. Space has grown meanwhile, so it is less than the distance says. */
export function lookBack(megaparsecs: number): number {
  const hubbleTime = 977.8e9 / HUBBLE;
  const hubbleLength = 299_792.458 / HUBBLE;
  let [z, distance, time] = [0, 0, 0];
  const step = 0.002;
  while (distance < megaparsecs && z < 1100) {
    // Steps grow, because far out the same step in redshift is less and less.
    const dz = step * (1 + z);
    const middle = z + dz / 2;
    const rate = Math.sqrt(MATTER * (1 + middle) ** 3 + 1 - MATTER);
    const part = Math.min(1, (megaparsecs - distance) / ((hubbleLength * dz) / rate));
    distance += ((hubbleLength * dz) / rate) * part;
    time += ((hubbleTime * dz) / (rate * (1 + middle))) * part;
    z += dz * part;
  }
  return time;
}

/** What follows from what is known about a place, worked out for just there and now. */
export function workedOut(world: PlaceholderWorld, where: Whereabouts, pose: CameraPose, date: Date): Fact[] {
  const { place, id } = where;
  const texts: [key: string, text: string | null | false][] = [];
  const now = date.getUTCFullYear();
  switch (place?.kind) {
    case 'body':
    case 'ground':
      texts.push(...ofBody(world, place.body));
      break;
    case 'star':
      texts.push(...ofStar(world, place.star, now));
      break;
    case 'exoplanet':
      texts.push(...ofExoplanet(world, place, now));
      break;
    case 'galaxy':
    case 'cluster': {
      const megaparsecs = world.galaxies.fromSun(place.kind === 'galaxy' ? place.galaxy.position : place.cluster.position).length();
      texts.push(...ofFar(megaparsecs, now));
      if (place.kind === 'galaxy' && world.galaxies.properName(place.galaxy)) texts.push(...ofWidth(place.galaxy.diameter));
      break;
    }
    case 'thing': {
      // What moves there comes first, because it is what one sees.
      const movement = world.garden!.motionAt({ thing: place.thing, atom: place.atom, part: place.part ?? null }, where.metres);
      if (movement) texts.push(['motion', say(movement.text)]);
      break;
    }
    default:
      texts.push(...ofRegion(world, id, pose));
  }
  const eye = where.id === 'Earth' || place?.kind === 'spot' || (place === null && world.galaxyAround(pose.frame)?.id === 'galaxy') ? onEarth(world, where, pose) : null;
  if (eye) texts.push(...ofLatitude(eye, date));
  return texts.flatMap(([key, text]) => (text ? [{ id: `${id}: ${key}`, text }] : []));
}

/** The latitude of whoever is on the Earth, or low over it. */
function onEarth(world: PlaceholderWorld, { place }: Whereabouts, pose: CameraPose): number | null {
  if (place?.kind === 'spot') return locate(place.spot.position).latitude;
  const planet = world.tree.get('planet');
  if (!pose.frame.isWithin(planet) || world.heightOverEarth(pose) > 40_000) return null;
  return locate(world.tree.transformPoint(pose.frame, planet, pose.position)).latitude;
}

type Texts = [key: string, text: string | null | false][];

function ofLatitude(latitude: number, date: Date): Texts {
  const radians = Math.PI / 180;
  const day = (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86_400_000;
  // How far north the Sun stands over the Earth today.
  const north = -23.44 * Math.cos((2 * Math.PI * (day + 10)) / YEAR);
  const height = 90 - Math.abs(latitude - north);
  // The Sun counts as up when its upper edge shows, which the air helps with.
  const cos = (Math.sin(-0.83 * radians) - Math.sin(latitude * radians) * Math.sin(north * radians)) / (Math.cos(latitude * radians) * Math.cos(north * radians));
  const hours = cos <= -1 ? 24 : cos >= 1 ? 0 : (2 * Math.acos(cos)) / radians / 15;
  return [
    ['turning', say('It feels as if everything here stood still, but the Earth is turning you round at {0} km/h.', rough(1670 * Math.cos(latitude * radians), 3))],
    [
      'day',
      hours === 24 ? say('Today the Sun does not set here at all.')
      : hours === 0 ? say('Today the Sun does not rise here at all.')
      : say('Today the Sun is up for about {0} {0:hour|hours} here. At noon it stands {1}° above the horizon.', number(Math.round(hours)), number(Math.max(1, Math.round(height)))),
    ],
  ];
}

/** Times that light needs, in words. */
function lightTime(metres: number): string {
  const seconds = metres / LIGHT_SPEED;
  if (seconds < 90) return say('{0} {0:second|seconds}', rough(seconds));
  if (seconds < 90 * 60) return say('{0} {0:minute|minutes}', number(Math.round(seconds / 60)));
  if (seconds < 48 * 3600) return say('{0} {0:hour|hours}', rough(seconds / 3600));
  if (seconds < 2 * YEAR * 86_400) return say('{0} {0:day|days}', number(Math.round(seconds / 86_400)));
  return say('{0} {0:year|years}', large(seconds / (YEAR * 86_400)));
}

function ofBody(world: PlaceholderWorld, body: Body): Texts {
  const { tree } = world;
  const { name } = body;
  if (name === 'Earth' && !body.place) return [];
  const between = (id: string) => tree.transformPoint(body.frame, tree.get(id), new Vector3()).length() * tree.get(id).metresPerUnit;
  const toEarth = between('planet');
  const days = toEarth / AIRLINER / 86_400;
  const fromSun = name === 'Sun' ? 0 : between('system') / AU;
  const sunlight = 1 / fromSun ** 2;
  const age = YEARS[name] ? (40 * YEAR) / YEARS[name] : 0;
  return [
    ['light', say('Light needs {0} from here to the Earth at the moment. From home, you see this place as it was that long ago.', lightTime(toEarth))],
    ['sunlight', name !== 'Sun' && name !== 'Moon' && (sunlight > 1 ? say('Sunlight is about {0} {0:time|times} stronger here than on Earth.', rough(sunlight)) : say('Sunlight is about {0} {0:time|times} weaker here than on Earth.', rough(1 / sunlight)))],
    [
      'age',
      age > 40 ? say('Somebody who turns 40 on Earth would turn {0} here, because a year is shorter here.', number(Math.floor(age)))
      : age >= 1 && say('Somebody who turns 40 on Earth would only turn {0} here, because a year is longer here.', number(Math.floor(age))),
    ],
    [
      'airliner',
      days < 2 * YEAR ? say('In an airliner, the way from the Earth to here would take {0} {0:day|days} at the moment.', rough(days))
      : say('In an airliner, the way from the Earth to here would take {0} {0:year|years} at the moment.', rough(days / YEAR)),
    ],
  ];
}

/** For anything so far away that its light is old. */
function sentOut(years: number, now: number): string {
  const year = Math.round(now - years);
  const text =
    years < 1000 ? say('The light from here that now reaches the Earth set out in about {0}.', String(year))
    : say('The light from here that now reaches the Earth set out about {0} {0:year|years} ago.', large(years));
  return [text, meanwhile(years, now)].filter(Boolean).join(' ');
}

const voyage = (lightYears: number) =>
  say('Voyager 1 flies at 17 km a second. From the Earth to here, it would need about {0} {0:year|years}.', large((lightYears * LIGHT_YEAR) / VOYAGER / (YEAR * 86_400)));

function ofStar(world: PlaceholderWorld, star: StarRef, now: number): Texts {
  const { stars } = world;
  const { absoluteMagnitude, kelvin, radiusMetres } = stars.facts(star);
  const parsecs = stars.fromSun(star).length();
  const suns = radiusMetres / SUN_RADIUS;
  const light = 10 ** ((SUN_MAGNITUDE - absoluteMagnitude) / 2.5);
  const heat = (kelvin / SUN_KELVIN) ** 4;
  const seen = absoluteMagnitude + 5 * Math.log10(parsecs / 10);
  const sunThere = SUN_MAGNITUDE + 5 * Math.log10(parsecs / 10);
  const system = planetsOf(world, star);
  return [
    ['light', sentOut((parsecs * PARSEC) / LIGHT_YEAR, now)],
    ['bright', light > 1.3 ? say('This star gives off about {0} {0:time|times} as much light as the Sun.', large(light)) : light < 0.7 && say('It would take about {0} such stars to shine as brightly as the Sun.', large(1 / light))],
    ['size', sizeOfStar(suns)],
    ['voyager', voyage((parsecs * PARSEC) / LIGHT_YEAR)],
    [
      'sun',
      sunThere < 1.5 ? say('In the sky of this star, the Sun is one of the brightest stars.')
      : sunThere < FAINTEST ? say('From here the Sun looks like any other star, just bright enough for the naked eye.')
      : say('From here the Sun is so faint that nobody could see it without a telescope.'),
    ],
    ['heat', heat > 1.6 ? say('Every square metre of this star gives off about {0} {0:time|times} as much light and heat as one of the Sun.', rough(heat)) : heat < 0.6 && say('Every square metre of this star gives off only about {0}% as much light and heat as one of the Sun.', rough(100 * heat))],
    ['seen', seen > FAINTEST + 0.5 ? say('From the Earth this star looks about {0} {0:time|times} too faint for the naked eye.', large(10 ** ((seen - FAINTEST) / 2.5))) : seen < FAINTEST - 0.5 && say('On a clear, dark night, this star can be seen from the Earth without a telescope.')],
    ['planets', system && say('Planets found at this star so far: {0}.', String(system.planets.length))],
  ];
}

function sizeOfStar(suns: number): string | null {
  const inOrbits = (suns * SUN_RADIUS) / AU;
  if ((suns * SUN_RADIUS) / EARTH_RADIUS < 1.3) return say('This star is only about as wide as the Earth.');
  if (suns < 0.03) return say('This star is only about {0} {0:time|times} as wide as the Earth.', rough((suns * SUN_RADIUS) / EARTH_RADIUS));
  if (inOrbits > 5.2) return say('In place of the Sun, this star would reach beyond the orbit of Jupiter.');
  if (inOrbits > 1.52) return say('In place of the Sun, this star would reach beyond the orbit of Mars.');
  if (inOrbits > 1) return say('In place of the Sun, this star would swallow the Earth.');
  if (inOrbits > 0.387) return say('In place of the Sun, this star would swallow Mercury.');
  if (suns > 1.25) return say('About {0} Suns would fit inside this star.', large(suns ** 3));
  if (suns < 0.8) return say('About {0} stars like this one would fit inside the Sun.', rough(suns ** -3));
  return say('This star is about as large as the Sun.');
}

function ofExoplanet(world: PlaceholderWorld, { planet, star, system }: { planet: Exoplanet; star: StarRef; system: PlanetSystem }, now: number): Texts {
  const { radius, radiusGuessed, mass, massKind, axis, periodDays, kelvin, year, kind } = planet;
  const birthdays = (30 * YEAR) / periodDays;
  const weight = !radiusGuessed && mass !== null && massKind === 'measured' ? mass / radius ** 2 : null;
  const starInSky = world.stars.facts(star).radiusMetres / SUN_RADIUS / axis;
  const lightYears = (world.stars.fromSun(star).length() * PARSEC) / LIGHT_YEAR;
  return [
    ['year', birthdays > 33 ? say('Somebody who is 30 on Earth would have had about {0} {0:birthday|birthdays} here.', large(birthdays)) : periodDays > 1.5 * YEAR && say('A year here lasts about {0} {0:time|times} as long as ours.', large(periodDays / YEAR))],
    ['light', sentOut(lightYears, now)],
    ['size', radiusGuessed ? say('How large this planet is, nobody has measured yet. It is a guess from its weight.') : radius > 1.3 && say('About {0} Earths would fit inside this planet.', large(radius ** 3))],
    [
      'weight',
      weight !== null &&
        (weight > 1.15 && kind === 'giant' ? say('At the top of its clouds you would weigh about {0} {0:time|times} as much as on Earth.', rough(weight))
        : weight > 1.15 ? say('Here you would weigh about {0} {0:time|times} as much as on Earth.', rough(weight))
        : weight < 0.85 ? say('Here you would weigh only about {0}% of what you weigh on Earth.', rough(100 * weight))
        : say('Here you would weigh about as much as on Earth.')),
    ],
    ['sky', starInSky > 1.5 ? say('Its star looks about {0} {0:time|times} as wide in the sky here as the Sun does in ours.', rough(starInSky)) : starInSky < 0.67 && say('Its star looks only about {0}% as wide in the sky here as the Sun does in ours.', rough(100 * starInSky))],
    ['warmth', kelvin !== null && warmth(kelvin, kind === 'rocky')],
    ['found', say('Until {0}, nobody knew that this planet exists.', String(year))],
    ['suns', system.twoStars && say('This planet has two suns. They dance round each other, and it goes round both.')],
    ['voyager', voyage(lightYears)],
  ];
}

function warmth(kelvin: number, ground: boolean): string | null {
  if (kelvin > 1811) return say('Even without any air it is so hot here that iron would melt.');
  if (kelvin > 1337) return say('Even without any air it is so hot here that gold would melt.');
  if (kelvin > 933) return say('Even without any air it is so hot here that aluminium would melt.');
  if (kelvin > 601) return say('Even without any air it is so hot here that lead would melt.');
  if (ground && kelvin > 180 && kelvin < 310) return say('Not too hot and not too cold: with the right air, water could be liquid here.');
  return kelvin < 150 ? say('Nowhere on Earth has nature ever made it as cold as it is here.') : null;
}

function ofFar(megaparsecs: number, now: number): Texts {
  const speed = HUBBLE * megaparsecs;
  return [
    ['light', sentOut(lookBack(megaparsecs), now)],
    [
      'speed',
      megaparsecs > EVENT_HORIZON ? say('Light that sets out from here today will never reach us, because space in between grows too fast.')
      : speed > LIGHT_SPEED / 1000 ? say('Space in between grows so fast that the distance to here gets larger faster than light could fly.')
      : megaparsecs > 30 && say('Space in between grows, so this moves away from us by about {0} km every second.', rough(speed)),
    ],
    ['voyager', megaparsecs < 2 && voyage((megaparsecs * MEGAPARSEC) / LIGHT_YEAR)],
  ];
}

function ofWidth(parsecs: number): Texts {
  const share = parsecs / MILKY_WAY;
  return [
    ['cross', say('Light needs about {0} {0:year|years} to cross this galaxy.', large((parsecs * PARSEC) / LIGHT_YEAR))],
    ['width', share > 1.25 ? say('This galaxy is about {0} {0:time|times} as wide as the Milky Way.', rough(share)) : share < 0.6 && say('Side by side, about {0} galaxies like this one would fit across the Milky Way.', rough(1 / share))],
  ];
}

/** In between things there is still the way to them. */
function ofRegion(world: PlaceholderWorld, id: string, pose: CameraPose): Texts {
  if (!['solar system', 'asteroid belt', 'beyond Neptune', 'nearby stars'].includes(id)) return [];
  const toEarth = world.metresTo(pose, world.tree.get('planet'));
  return [['radio', say('A radio call from the Earth to here would take {0}, and the answer as long again.', lightTime(toEarth))]];
}
