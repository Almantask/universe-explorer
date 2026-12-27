/** What moves in space, and why. How fast that is shown depends on the view, so it is said apart from this. */

/** How many seconds go by in one, from slow to fast, and how to say that. */
export const PACES: readonly [name: string, seconds: number][] = [
  ['1 minute a second', 60],
  ['15 minutes a second', 900],
  ['1 hour a second', 3600],
  ['6 hours a second', 21_600],
  ['1 day a second', 86_400],
  ['1 week a second', 604_800],
  ['1 month a second', 2_629_800],
  ['Half a year a second', 15_778_800],
];
/** For whole galaxies. */
export const GALAXY_PACE: readonly [name: string, years: number] = ['5 million years a second', 5e6];

/** How the planets, the Moon and some other worlds turn. */
export const TURNS: Record<string, string> = {
  Mercury: 'Mercury turns once in 59 days. Three turns take exactly as long as two trips round the Sun, because the pull of the Sun keeps them in step. From one sunrise to the next, 176 days go by.',
  Venus: 'Venus turns the other way round from nearly all planets, and more slowly than any of them: once in 243 days. Its clouds, which are left out here, race round it in only four days.',
  Earth: 'The Earth turns towards the east, once in 24 hours, so the Sun, the Moon and the stars seem to move to the west. The light around the poles at night is the aurora, where particles from the Sun hit the air 100 to 300 km up. Its shape is made up, but not where it usually glows. Near the ground, it is the same moment again as before.',
  Moon: 'The Moon turns once in 27 days, exactly as long as it takes to go round the Earth. So it always shows us the same side. The Sun still shines on all of it in turn: a day there lasts two weeks, and so does a night.',
  Mars: 'Mars turns once in 24 hours and 37 minutes, so a day there is nearly as long as ours. Its axis is tilted about as much as that of the Earth, which gives it seasons too.',
  Jupiter: 'Jupiter turns faster than any other planet, once in less than 10 hours. That makes it bulge at the middle, and pulls its clouds into bands. The bands also race past each other at up to 500 km/h, which is left out here.',
  Saturn: 'Saturn turns once in less than 11 hours. Its rings turn as well, but they look the same all the way round, so you cannot see it. They are pieces of ice that all go round on their own: the inner ones in 6 hours, the outer ones in 14.',
  Uranus: 'Uranus lies on its side, perhaps because something large once hit it. So it rolls round the Sun like a ball. It turns once in about 17 hours, but its haze shows hardly anything to see that by.',
  Neptune: 'Neptune turns once in about 16 hours. The fastest winds of all planets blow there, at up to 2,000 km/h against the turn. They are left out here.',
  Phobos: 'Phobos goes round Mars in 7 hours and 39 minutes, faster than Mars itself turns, and turns once in the same time. So the same end of it always points at Mars. The tides that it raises there hold it back, which makes it sink towards Mars by about 2 metres in a century.',
  Triton: 'Triton goes round Neptune in less than 6 days, against the turning of the planet. No other large moon does that. It turns once in the same time, so it always shows Neptune the same side.',
  Pluto: 'Pluto and Charon both turn once in 6 days and 9 hours, which is also how long they take to go round each other. So each always shows the other the same side, like two dancers who hold hands. Both lie on their side, as Uranus does.',
  Charon: 'Charon and Pluto both turn once in 6 days and 9 hours, which is also how long they take to go round each other. From Pluto, Charon always stands at the same place in the sky, and from one half of Pluto it is never seen at all.',
  Ceres: 'Ceres turns once in about 9 hours. Its axis stands almost upright, so near its poles there are craters into which the Sun never shines. In some of them lies ice.',
  Vesta: 'Vesta turns once in 5 hours and 21 minutes. Telescopes on Earth saw it grow brighter and dimmer with every turn, long before a probe went there, because it is lumpy and has lighter and darker sides.',
  Bennu: 'Bennu turns once in 4 hours and 18 minutes, and a little faster every year: the sunlight that it takes in and gives off again as heat pushes it round. Loose stones creep towards its equator, which makes it look like a spinning top.',
};
/** What goes for all moons that are not named above. */
export const MOON_TURNS =
  'Like nearly all large moons, this one turns once in the time that it takes to go round its planet, so it always shows it the same side. Long ago it probably turned faster. The pull of the planet held it back until the two were in step.';
export const MOONS_CIRCLE =
  'Moons go round a planet the way planets go round the Sun: the nearer, the faster. Where this one is at the date shown follows from orbits that NASA worked out, and is right to about a degree.';
export const MOON_CIRCLES =
  'The Moon goes round the Earth once in 27 days, at about 1 km a second. The Earth pulls at it all the time, but it moves sideways so fast that it keeps missing. Its path is tilted a little, so at most new moons its shadow passes the Earth by.';
export const PLANETS_CIRCLE =
  'All planets go round the Sun the same way, because they formed from one turning disc of gas and dust. Those near the Sun are faster: the pull is stronger there, and the way is shorter. Where each one is at the date shown is worked out as astronomers do it.';
export const FAR_PLANET_TURNS =
  'This planet goes round its star in less than a month. Planets that near are held by the pull of their star, so that they always show it the same side, as far as anybody knows. It is always day there, and always night on the other side.';
export const FAR_PLANET_CIRCLES =
  'How fast planets like this one turn has been measured for hardly any, so it is not shown turning. Only the light on it changes, because it goes round its star.';
export const FAR_PLANETS_CIRCLE =
  'These planets go round their star. How long each one takes was measured, often because the star gets a little darker or wobbles each time. The nearer to the star, the faster, just as with ours.';

/** What goes on on the face of a star. */
export const STARS_BOIL = {
  Sun: 'The Sun boils. Hot gas comes up, glows, cools and sinks again along the darker edges. The small cells are as wide as Lithuania and Poland together and last ten minutes. Dark spots are cooler, because magnetic fields hold back the heat. Where the cells, spots and arches are is made up, and all is shown more clearly than the eye would see it.',
  sunlike: 'This star boils like the Sun: hot gas comes up, glows, cools down and sinks again. Nobody has seen its face from nearby. The cells follow from its size and temperature, and the spots and how fast it turns are made up.',
  giant: 'Giant stars are so puffed up that only a few huge cells of gas boil on their face. Some are many times as wide as the Sun. Astronomers saw this happen on the star R Doradus, where the cells change within a month. The cells here follow from the size and temperature of this star, and their shapes are made up.',
  dwarf: 'Most red dwarfs boil all the way down to their middle. The cells on their face are small, but many of these stars have large dark spots. The cells follow from the size and temperature of this star. The spots and how fast it turns are made up.',
  hot: 'Stars as hot as this one hardly boil at their face: the light itself carries the heat out. So it looks smooth, and there is little to see move. Most of them turn much faster than the Sun, often once in a day or two.',
  remnant: 'This is the core that is left of a star like the Sun. It makes no new heat. It only glows and cools down, which takes many billions of years, so nothing on it seems to move.',
} as const;

/** What sets some stars apart, which shows better than how they boil. */
export const STARS_DIFFER = {
  pair: 'Two stars go round each other here, so close together that from Earth they look like one. How long a round takes was measured, from the way their light shifts. Where on it they are just now is made up. Where one lights up the other from nearby, it heats that side.',
  breathing: 'This star swells and shrinks as if it breathed, and is hottest while it swells. For stars like this one, a longer breath means a brighter star. So by timing them in other galaxies, astronomers find out how far away those are. How long a breath takes was measured.',
  swinging: 'Red giants as large and cool as this one swell and shrink, over months or years. Their gas thins out so slowly that they have no sharp edge, and some of it is lost with every swing. The Sun will do the same in more than seven billion years, before it goes out.',
  disc: 'This star turns so fast that it is close to flying apart, and it has thrown gas off into a disc around it. The disc glows in the red light of hydrogen. On some stars such a disc was gone for years and then came back. The shape of this one is made up.',
  patches: 'Hardly any gas stirs on the face of this star, and its strong magnetic field keeps metals such as chromium together in patches. As it turns, they come into view and go again, which is how astronomers time its turns. Where the patches are is made up.',
  ripples: 'Waves run round this star, driven by gas deep inside that holds back heat and lets it go again. They make its light flicker, mostly by a few percent or less, and many times a day on some stars. They are shown more clearly here, and their shapes are made up.',
  spotted: 'This star turns fast for one so cool, so its magnetic field is strong. Its dark spots are far larger than those of the Sun, and can even cover a pole. Outbursts light up its face for some minutes. Where the spots are is made up, and so is when it flares.',
} as const;

export const MILKY_WAY_TURNS =
  'The Milky Way turns, and the Sun with us goes round once in about 220 million years. Since the dinosaurs died out, that was not even a third of a turn. The arms are where stars and gas crowd together: stars move into them and out again. That is left out here, and so is the bar in the middle turning a little faster.';
export const GALAXY_TURNS =
  'Galaxies like this one turn, once in a few hundred million years. How fast it goes here follows from the size of the galaxy. That its arms trail behind is usual, but which way round this one turns is a guess.';
