import type { Explanations } from '../explained';
import { LANDMARKS } from './englishLandmarks';

/** What things are, how they work and why they matter, in a few sentences each. The same topics are in lithuanian.ts. */
export const EXPLANATIONS: Explanations = {
  // --- The Sun and its planets ---------------------------------------------
  Sun: [
    'The Sun is a ball of hot gas, mostly hydrogen and helium. In its core, at about 15 million degrees, hydrogen turns into helium, and every second about four million tonnes of matter become energy. That energy takes many thousands of years to work its way out, and then only 8 minutes to reach the Earth as light. Nearly all life here runs on it. The Sun is 4.6 billion years old, and about halfway through its life.',
    'Sun',
  ],
  Mercury: [
    'The smallest planet, and the closest to the Sun. It goes round in 88 days, but turns so slowly that one day there, from sunrise to sunrise, lasts 176. It has hardly any air to hold warmth, so it gets to about 430 °C by day and −180 °C at night. Its iron core is huge, about 85% of its width. One idea is that a great impact threw off much of the rock that once lay around it.',
    'Mercury (planet)',
  ],
  Venus: [
    'Almost as large as the Earth, but the hottest planet of all: about 465 °C, by day and by night. Its thick air is nearly all carbon dioxide, which lets sunlight in and keeps the heat from getting out. This is the greenhouse effect, gone to an extreme. On the ground the air presses as hard as the sea does 900 metres down. Venus also turns backwards, so there the Sun rises in the west.',
    'Venus',
  ],
  Earth: [
    'The only place where life is known. Water can be liquid here, because the Earth is at the right distance from the Sun and has enough air. Its crust is broken into plates that move a few centimetres a year, push up mountains and feed volcanoes. Molten iron that stirs deep inside makes a magnetic field, which holds off much of the stream of particles from the Sun. The Earth formed about 4.5 billion years ago.',
    'Earth',
  ],
  Moon: [
    'The Moon probably formed about 4.5 billion years ago, when a body as large as Mars hit the young Earth and threw rock into orbit. The pull of the Earth has slowed its turning, so it always shows us the same face. The dark plains on it are old floods of lava. Its own pull raises the tides in our seas. Between 1969 and 1972, twelve people walked on it.',
    'Moon',
  ],
  Mars: [
    'Mars is red from rust: its dust is full of iron that has bound oxygen. Dry river beds and lake floors show that water ran there more than 3 billion years ago. Then Mars lost most of its air. What is left of the water is mostly ice, at the poles and under the ground. Olympus Mons, the tallest volcano known on any planet, rises about 22 km. Whether anything ever lived on Mars is still an open question.',
    'Mars',
  ],
  Jupiter: [
    'The largest planet, with two and a half times the mass of all the others together. It is mostly hydrogen and helium, and has no ground to stand on. Its stripes are clouds, driven round by strong winds. The Great Red Spot is a storm wider than the Earth, which has been watched since the 19th century. Its four largest moons, which Galileo saw in 1610, can be seen with binoculars.',
    'Jupiter',
  ],
  Saturn: [
    'A giant of hydrogen and helium, so light for its size that it would float in water. Its rings are countless pieces of ice, from tiny grains to blocks as large as a house. The bright rings are wider than twice the planet, but in most places only some ten metres thick. They may be the remains of a moon or a comet that was torn apart. How old they are is still argued about.',
    'Saturn',
  ],
  Uranus: [
    'Uranus lies on its side, so each pole has 42 years of light and then 42 years of dark. Something large may have knocked it over long ago. Below its hydrogen and helium is a hot, dense mix of water, ammonia and methane. Methane in the air swallows red light, which leaves the planet pale blue-green. William Herschel found it in 1781. It was the first planet found with a telescope.',
    'Uranus',
  ],
  Neptune: [
    'The farthest planet, 30 times as far from the Sun as the Earth. It was found by calculation: Uranus did not move quite as it should, and Urbain Le Verrier worked out where another planet had to be that pulled at it. In 1846 Johann Galle pointed his telescope there, and found it the same night. Its winds are the fastest known on any planet of the Sun, up to about 2,000 km/h. One year there lasts 165 of ours.',
    'Neptune',
  ],
  'ground of Moon': [
    'With no air and no rain, hardly anything wears away here. Craters from billions of years ago are still there, and the footprints of the astronauts may last for millions. A crater forms when a rock hits the ground at many kilometres per second and explodes. That is why nearly all of them are round, even if the rock came in at a slant. The grey dust on top was ground up by countless small hits.',
    'Impact crater',
  ],
  'ground of Mars': [
    'Thin air carries fine, rusty dust across Mars, and now and then a storm of it wraps the whole planet. Water, ice, wind and lava have all shaped this ground: there are valleys cut by rivers, fields of dunes, and volcanoes far taller than any on Earth. They could grow so tall because the crust of Mars does not move along, so lava kept coming up in the same place for a very long time.',
    'Geology of Mars',
  ],
  'ground of Mercury': [
    'Craters cover most of Mercury, because it has no air to stop what falls in, and no rain to wear the marks away. Its long cliffs are wrinkles: as the iron core cooled, the whole planet shrank by several kilometres, and its crust buckled. Some craters near the poles never see the Sun. There is ice in them, on the planet that is closest to the Sun.',
    'Geology of Mercury',
  ],
  'ground of Venus': [
    'Nobody can see this ground from above, because thick clouds with sulphuric acid in them hide it. Radar goes through them, and most of what is known comes from the Magellan spacecraft, which mapped it in the early 1990s. Volcanoes and plains of lava cover most of it. There are few craters, so the surface must be young for a planet, perhaps some 500 million years. No lander has worked here for much longer than two hours.',
    'Geology of Venus',
  ],
  'ground of gas': [
    'There is no ground here. What looks like a surface is only the top of the clouds. Further down the gas gets thicker and hotter, until it is more like a liquid, and nowhere is there an edge that one could stand on. In 1995 a probe of the Galileo spacecraft fell into Jupiter. It sent data for about an hour, until the heat and the pressure stopped it.',
    'Gas giant',
  ],

  Phobos: [
    'The larger of the two moons of Mars, about 27 km long and shaped like a potato. It may be an asteroid that Mars caught, or a pile of what flew up when something hit Mars. It goes round only 6,000 km above the ground, closer than any other moon to its planet. Long grooves run all over it, and nobody is quite sure what made them. A Japanese probe is to bring back a piece of it.',
    'Phobos (moon)',
  ],
  Io: [
    'Of all worlds that we know, none has more volcanoes than Io. Jupiter pulls at it, and so do the moons Europa and Ganymede, so its shape changes by up to 100 metres on every round. That rubbing heats it so much that rock melts inside. Its colours are sulphur in many shades, thrown out by the volcanoes. Io is about as large as our Moon, and as heavy.',
    'Io (moon)',
  ],
  Europa: [
    'A ball of rock with a shell of ice, a little smaller than our Moon. Below the ice there seems to be an ocean of salt water, kept liquid by the pull of Jupiter, which bends the moon a little on every round. The ice has hardly any craters, so it must be young, and it is covered with cracks. Where water meets warm rock there may be all that life needs. So Europa is one of the best places to look for it.',
    'Europa (moon)',
  ],
  Ganymede: [
    'The largest moon in the Solar System. It is made of rock and ice in about equal parts, with a core of iron that makes a magnetic field. Its dark ground is some 4 billion years old and full of craters. The lighter ground is younger: there the ice was torn apart and pulled into long grooves. Galileo Galilei found it in 1610 with one of the first telescopes, together with Io, Europa and Callisto.',
    'Ganymede (moon)',
  ],
  Callisto: [
    'Almost as large as the planet Mercury, but only a third as heavy, because half of it is ice. Callisto is so far from Jupiter that it was never kneaded and heated like the moons further in. So hardly anything has happened there since it formed, apart from impacts. Its old ground is one of the darkest among the large moons, and every fresh crater shows up as a bright spot of clean ice.',
    'Callisto (moon)',
  ],
  Mimas: [
    'The smallest and innermost of the round moons of Saturn, almost all of it ice. Its huge crater was named after William Herschel, who found the moon in 1789. The impact must nearly have shattered it: on the opposite side there are cracks. The pull of Mimas also keeps a gap in the rings of Saturn clear, the Cassini Division, which can be seen from Earth with a good telescope.',
    'Mimas',
  ],
  Enceladus: [
    'A small, bright moon with an ocean under its ice. Near the south pole there are four long cracks, called tiger stripes, where water and steam shoot out. The heat for that comes from the pull of Saturn, which bends the moon on every round. In the spray the probe Cassini found signs of warm springs on the floor of the ocean. On Earth, such springs are full of life.',
    'Enceladus',
  ],
  Tethys: [
    'A moon of almost pure ice, about 1,060 km across. Two things stand out on it: the huge, shallow crater Odysseus, whose floor has sunk back until it is as curved as the moon itself, and a valley that runs from near one pole to near the other. The valley may have opened when water froze inside and pushed the crust apart. Giovanni Cassini found this moon in 1684.',
    'Tethys (moon)',
  ],
  Dione: [
    'A moon of ice around a large core of rock, about 1,120 km across. The side that goes ahead is full of craters, and the side behind is crossed by bright cliffs, where the crust has cracked. Some of its plains are smooth, so water may once have flowed there and frozen. There may even be an ocean deep inside. Giovanni Cassini found Dione in 1684.',
    'Dione (moon)',
  ],
  Rhea: [
    'The second-largest moon of Saturn, a ball of ice with some rock, about 1,530 km across. It looks much as it did billions of years ago: craters lie on top of craters. The bright web on one side is made of cliffs of ice, like those on Dione. For a time it was thought that Rhea might have rings of its own, but the probe Cassini looked for them and found none.',
    'Rhea (moon)',
  ],
  Titan: [
    'The only moon with thick air: it is mostly nitrogen, like ours, and presses even harder. Sunlight turns the methane in it into an orange haze that hides the ground. Methane also takes the part that water has on Earth: it falls as rain, carves valleys and fills lakes near the poles. The ground itself is water ice, as hard as rock. The probe Huygens landed there in 2005.',
    'Titan (moon)',
  ],
  Iapetus: [
    'A moon with two faces. Dark dust from an outer moon rains on the side that goes ahead. Dark ground gets warmer in the sun, so ice there turns to vapour and settles on the other side, which makes the dark side ever darker and the bright one ever brighter. Along the equator runs a ridge up to 20 km high. Perhaps it is what is left of a ring that came down.',
    'Iapetus (moon)',
  ],
  Triton: [
    'The only large moon that goes round against the turning of its planet. So it cannot have formed there: Neptune must have caught it, and it was probably once a world like Pluto. Its ground is frozen nitrogen, water and carbon dioxide, with hardly any craters, so it is young. Part of it looks like the skin of a melon. All that is known from nearby comes from Voyager 2, which flew past in 1989.',
    'Triton (moon)',
  ],
  Charon: [
    'The largest moon of Pluto, half as wide as Pluto itself. The two probably came together after a slow collision, long ago. A belt of canyons, deeper than the Grand Canyon, runs round its middle: water inside froze, swelled and tore the crust. James Christy found Charon in 1978, as a bump on blurred photos of Pluto. New Horizons flew past in 2015, and saw one half of it well.',
    'Charon (moon)',
  ],
  Pluto: [
    'A dwarf planet of rock and ice, found by Clyde Tombaugh in 1930. It was counted as the ninth planet until 2006, when so many others like it had turned up beyond Neptune that they got a name of their own. New Horizons flew past in 2015 and found mountains of water ice, glaciers of nitrogen and a thin blue haze. A year there lasts 248 of ours, and for 20 of those Pluto is nearer to the Sun than Neptune.',
    'Pluto',
  ],
  Ceres: [
    'The largest thing between Mars and Jupiter, about 940 km across, and the only dwarf planet that near to the Sun. About a quarter of it is water, nearly all of it ice, and there may still be some salty water deep down. The probe Dawn circled it from 2015 to 2018 and found bright spots of salt and a lone volcano of ice. Giuseppe Piazzi found Ceres on the first day of 1801.',
    'Ceres (dwarf planet)',
  ],
  Vesta: [
    'The second-heaviest body in the asteroid belt, about 525 km across. It is one of the first small worlds that formed, and got so hot that it melted: iron sank into its middle and lava flowed on top. Then it stopped growing. Two huge impacts in the south threw so much rock into space that pieces of it still fall on the Earth. The probe Dawn circled Vesta in 2011 and 2012.',
    '4 Vesta',
  ],
  Bennu: [
    'A loose heap of dark rubble, only about 490 metres across. It is what came together again after a larger asteroid was shattered. It comes close to the Earth every six years or so. The probe OSIRIS-REx circled it from the end of 2018, mapped every stone larger than a football, and brought some of it home in 2023. Bennu is by far the smallest world that is mapped here.',
    '101955 Bennu',
  ],
  'ground of ice': [
    'So far from the Sun, water is a kind of rock. It makes up the ground, the mountains and the cliffs. Craters show how old the ground is: where there are many, nothing has covered them for billions of years. Where there are few, something has made the ground new. That can be water that came up and froze, or ice that flowed slowly, as glaciers do. Dust and radiation darken the ice with time.',
    'Icy moon',
  ],
  'ground of lava': [
    'Everything here was thrown up by volcanoes or flowed out of them. Sulphur gives the ground its yellow and orange, and frozen sulphur dioxide its white. The black spots are fresh lava. There are mountains too, some twice as high as Everest. They are blocks of crust that were pushed up, because new lava on top keeps pressing the old crust down. Every year Io gets about a centimetre of new ground.',
    'Volcanism on Io',
  ],
  'ground of Titan': [
    'Below the haze lies a landscape that looks strangely like home. There are river valleys, dunes, lakes and even weather. But the rivers are of methane, the pebbles of ice, and the dunes of grains like soot. The dark bands near the equator are seas of dunes. The map here was made in infrared light and with 4 km to a pixel, so lakes and rivers are too small for it.',
    'Titan (moon)',
  ],
  'ground of asteroid': [
    'On worlds this small there is no air, and hardly any weight. Whatever hit them left a crater, and much of the rock that flew up never came down again. What did fall back lies there as loose dust and boulders. Without wind or water nothing wears them away, but small impacts and the change between hot days and cold nights slowly crack the stones.',
    'Asteroid',
  ],

  // --- Seen from the ground ------------------------------------------------
  building: [
    'Maps of buildings are mostly made from above. People, or computers that have learned it, trace each roof in photos from planes and satellites. Heights come from laser light: a plane sends down pulses and times how long they take to come back. Where nobody has measured, the height has to be guessed, for example from the number of storeys.',
    'Lidar',
  ],
  ground: [
    'The photo and the shape of the ground are measured apart from each other. A plane or a satellite takes the photo, and a computer straightens it, so that everything lies where it would on a map. Heights come from radar or laser light that is sent down and comes back. Laid over each other, the two make ground that you can walk on.',
    'Orthophoto',
  ],
  'daytime sky': [
    'Sunlight is a mix of all colours. The molecules of the air scatter blue light much more than red, so blue comes to us from all over the sky. When the Sun is low, its light has a longer way through the air and loses most of its blue, and what is left is orange and red. This is called Rayleigh scattering. The Moon has no air, so its sky is black even by day.',
    'Rayleigh scattering',
  ],
  constellation: [
    'People have always joined bright stars into pictures, to remember them, to follow the seasons and to find their way. Each culture saw its own. In 1922 astronomers agreed on 88 of them, and soon after they drew borders, so that every spot of the sky belongs to exactly one. The stars of one are mostly no neighbours: they only lie the same way from here. From another star the pictures would fall apart.',
    'Constellation',
  ],
  path: [
    'A planet falls towards the Sun all the time, but it also moves sideways so fast that it keeps missing it. That is an orbit. In 1609 Johannes Kepler showed that it is not a circle but an ellipse, with the Sun a little off the middle, and that a planet goes faster when it is closer in. Isaac Newton then found out why: gravity gets weaker with the square of the distance. All the planets go round the same way, because they formed in one turning disc.',
    'Orbit',
  ],

  // --- Stars ---------------------------------------------------------------
  'white dwarf': [
    'This is what is left when a star like the Sun has burned out. It has blown its outer layers away, and the bare core has shrunk to about the size of the Earth. It still has about half the mass of the Sun or more, so a spoonful of it would weigh tonnes. No more energy is made in it. It only cools down, over billions of years. The Sun will end like this too.',
    'White dwarf',
  ],
  'red dwarf': [
    'Red dwarfs are the most common stars of all: about three out of four are of this kind. Yet they are so small, cool and faint that not one can be seen with the naked eye. They burn their hydrogen so slowly that they will shine for much longer than the universe has existed so far. Many have planets of rock close by. Many also flare up now and then, which could be hard on anything that lives there.',
    'Red dwarf',
  ],
  supergiant: [
    'Only heavy stars get this bright, and they pay for it: their fuel lasts for some millions of years, not billions. Towards the end the heaviest make one element after another in their core, up to iron. Iron gives no more energy, so the core collapses within a second, and the star can explode as a supernova. That spreads oxygen, silicon and other elements through space. New stars, planets and we ourselves are made of them.',
    'Supergiant',
  ],
  'giant star': [
    'A star swells into a giant when the hydrogen in its core runs out. The core shrinks and heats up, and hydrogen goes on burning in a shell around it. That pushes the outer layers out to many times their size, where they cool down and turn orange or red. The Sun will do the same in about 5 billion years. It will swallow Mercury and Venus, and perhaps the Earth.',
    'Red giant',
  ],
  'hot star': [
    'The hotter a star is, the bluer its light. Hot stars are heavier than the Sun and have more fuel, but they burn it far faster. A star of ten Suns shines thousands of times as brightly and is used up after some 20 to 30 million years. So the hottest blue stars are always young. Few stars are of this kind, but many of the brightest ones in the night sky are, because they can be seen from so far away.',
    'Main sequence',
  ],
  'orange dwarf': [
    'Orange dwarfs are a little smaller, cooler and fainter than the Sun. They burn their hydrogen steadily for tens of billions of years, longer than the Sun can. They also flare up less than red dwarfs do. That makes them good places to look for life: a planet there would have plenty of time, and a calm star.',
    'K-type main-sequence star',
  ],
  'star like the Sun': [
    'This star is much like the Sun. In its core hydrogen turns into helium, and that keeps it shining steadily for billions of years. A star just like the Sun lives for about 10 billion years in all. Fewer than one star in ten is of this kind. Many of them have planets. Whether any of those is like the Earth is one of the great questions of astronomy.',
    'G-type main-sequence star',
  ],
  'imagined star': [
    'Stars of other galaxies can only be told apart in the nearest ones, even with the best telescopes. Of the rest we see the light of all their stars together. Its colour tells about how old they are, and its spectrum how fast they move. So the stars here are scattered by chance, in the shape that a galaxy like this usually has.',
    'Stellar population',
  ],

  // --- Planets of other stars ----------------------------------------------
  'rocky planet': [
    'Planets of rock are small, and so they are hard to find. Up to about one and a half times the width of the Earth, a planet is mostly rock and iron, because it is too small to hold on to much light gas. Whether water could be liquid on it depends on how much light it gets, and on its air. For most of them nobody knows yet whether they have any. The James Webb Space Telescope looks for it in the light of their stars.',
    'Terrestrial planet',
  ],
  'cloudy planet': [
    'Planets between the size of the Earth and Neptune are among the most common ones around other stars, and yet the Sun has none. They probably have a core of rock, perhaps with ice, under a deep layer of hydrogen, helium or steam. A star can blow this gas away if the planet is too close. Then a bare ball of rock may be all that is left.',
    'Mini-Neptune',
  ],
  'giant planet': [
    'Giant planets are mostly hydrogen and helium around a denser core. They have to grow fast, because the disc of gas around a young star is gone after a few million years. Their strong pull makes their star wobble, which is one of the ways to find them. It also pushes smaller planets about, and so it shapes everything around that star.',
    'Gas giant',
  ],
  'hot Jupiter': [
    'A giant this close to its star is called a hot Jupiter. It goes round in a few days and probably always turns the same side to its star. There was too little material for it to grow so close in, so most likely it formed further out and moved. The first planet found around a star like the Sun, 51 Pegasi b, was of this kind. Michel Mayor and Didier Queloz found it in 1995, and got a Nobel Prize for it in 2019.',
    'Hot Jupiter',
  ],
  'path of a far planet': [
    'Most paths like this one were worked out, not seen. A star that dims or wobbles again and again tells how long its planet takes to go round. The light of the star tells how heavy it is. From these two follows how far out the planet must be, by a law that Johannes Kepler found in 1618. Many of the known planets are closer to their star than Mercury is to the Sun, because those are the easiest to find.',
    "Kepler's laws of planetary motion",
  ],

  // --- Galaxies ------------------------------------------------------------
  'milky way': [
    'The Milky Way is a flat, turning disc of more than a hundred billion stars, with gas and dust between them. The Sun takes about 230 million years to go round once. In the middle sits a black hole as heavy as four million Suns. The arms are not fixed bunches of stars, but more like traffic jams: stars and gas crowd together there and move on, and new stars light up. We look at the disc from inside, so we see it as a band across the night sky.',
    'Milky Way',
  ],
  galaxy: [
    'A galaxy is a great family of stars, gas, dust and dark matter, held together by gravity. A small one has some millions of stars, and a large one hundreds of billions. Its stars move so fast that they would fly apart if there were nothing but what we can see. So most of its mass must be something that gives no light: dark matter. The light of a galaxy has been on its way for so long that we see it as it was in the distant past.',
    'Galaxy',
  ],
  'round galaxy': [
    'This galaxy has no spiral arms. Galaxies that are round like a ball or an egg are called elliptical. In those the stars go every which way, like bees in a swarm. The large ones grew by swallowing others, which mixed up the paths of their stars. Galaxies without arms have little cold gas left to make new stars from, so most of their stars are old and yellowish. The very largest galaxies are of this kind.',
    'Elliptical galaxy',
  ],
  'spiral galaxy': [
    'Most large galaxies with a disc have spiral arms. An arm is where gas is squeezed together, so that new stars form in it. The hottest of those are blue and live for only a few million years, so they light up the arm and burn out before they get far from it. The older, yellow stars are mostly in the middle. One turn takes a few hundred million years. The Milky Way is a galaxy like this too.',
    'Spiral galaxy',
  ],
  'small galaxy': [
    'Small galaxies are the most common kind, but they are faint and easy to miss. They have from some thousands to a few billion stars, and seldom a clear shape. Many of them circle a larger galaxy, which slowly pulls them apart and swallows them in the end. The Milky Way has done so to several, and is at it now. Small galaxies have an especially large share of dark matter, so they are a good place to learn about it.',
    'Dwarf galaxy',
  ],
  'red galaxy': [
    'When a galaxy runs out of cold gas, it makes no more new stars. The blue ones burn out first, because they use up their fuel fast, and the orange and red ones stay. So the whole galaxy turns red. What takes the gas away is still being studied. A giant black hole in the middle can blow it out or keep it too hot. Surveys look for these galaxies, because they mark where in space much matter has gathered.',
    'Elliptical galaxy',
  ],
  'busy galaxy': [
    'In this galaxy, large clouds of gas are falling together into new stars. The hottest of those make the gas around them glow in a few exact colours, such as those of oxygen. A survey looks for these colours, and sees how far they have shifted to the red, which tells the distance. About 10 billion years ago the universe made stars some ten times as fast as it does now, and galaxies like this were everywhere.',
    'Star formation',
  ],
  quasar: [
    'In the middle of nearly every large galaxy sits a black hole of millions or billions of Suns. When a lot of gas falls towards it, the gas swirls round in a disc and gets so hot that it outshines all the stars of the galaxy. That is a quasar. The black hole itself stays dark. Quasars can be seen across most of the universe, and their light shows what it was like billions of years ago.',
    'Quasar',
  ],
  cluster: [
    'Clusters are the largest things that gravity holds together. Their galaxies fly about at around a thousand kilometres per second, and would escape if there were only the matter that we see. That is how Fritz Zwicky first came upon dark matter in 1933. Between the galaxies is thin gas at tens of millions of degrees, which weighs more than all their stars. Clusters lie where the threads of the great web of galaxies meet.',
    'Galaxy cluster',
  ],
  group: [
    'Many galaxies live in small groups like this one, and so do we. Ours is called the Local Group: the Milky Way, the Andromeda Galaxy, and a crowd of small ones. The galaxies of a group circle one another slowly, and over billions of years some of them meet and merge. The universe expands, but not in here, because within a group gravity is stronger.',
    'Galaxy group',
  ],
  'oldest light': [
    'At first the universe was so hot that atoms could not hold together, and light could not get far in the fog of loose electrons. After 380,000 years it had cooled to about 3,000 degrees, atoms formed, and light was free to go. Space has stretched about 1,100 times since then, and so have the waves of that light, into microwaves. The spots differ by only about one part in 100,000. Out of the slightly denser ones grew the galaxies of today. Arno Penzias and Robert Wilson came upon this light by chance in the 1960s.',
    'Cosmic microwave background',
  ],

  // --- The homestead, and the things in it ---------------------------------
  homestead: [
    'A Lithuanian farm used to be a small world of its own. Wooden buildings stood around a yard, each with its own job: the house, a granary, a barn, a cattle shed and often a bathhouse. Around them were a garden, fruit trees and a well. Old ones from all parts of the country have been brought together in the open-air museum at Rumšiškės, near Kaunas.',
    'Rumšiškės',
  ],
  'thing salt': [
    'A sodium atom gives one electron to a chlorine atom. That leaves one of them positive and the other negative, so they attract each other from all sides. The best way to pack them is a grid of cubes, which is why real grains of salt are often small cubes too. Water pulls the atoms apart, and so salt dissolves. Our body needs some of it: nerves send their signals with sodium.',
    'Sodium chloride',
  ],
  'thing sand': [
    'Sand is what is left when rock falls apart. Rain, frost and rivers break it down, and its softer minerals turn into clay. Quartz is hard and hardly dissolves, so it stays, and ends up on beaches and in dunes. Each of its silicon atoms is held by four oxygen atoms, in a net without a weak spot. Glass and concrete are made with sand, more of it every year than of almost anything else.',
    'Sand',
  ],
  'thing iron': [
    'In a metal the outermost electrons belong to no single atom. They move freely through all of it and hold it together, so iron conducts electricity and can bend without breaking. A little carbon turns it into steel, which is much stronger. Air and water together make iron rust, and the paint on a gate keeps them away. With iron tools people could clear forests and plough heavy soil, so a whole age is named after it.',
    'Iron',
  ],
  'thing rock': [
    'Granite was once melted rock, deep in the crust. It cooled so slowly that its crystals had time to grow large enough to see. The continents are largely built from rocks like it. Boulders of granite lie all over Lithuania, although none of the granite below the country reaches the surface. Glaciers brought them from Scandinavia during the ice ages, and left them behind when they melted, more than 10,000 years ago.',
    'Granite',
  ],
  'thing glass': [
    'Glass is melted sand that cooled too fast to turn into a crystal. Its atoms stayed in a muddle, as in a liquid, but fixed in place. We can see through it because its electrons cannot take up the energy of visible light, and because there are no edges between crystals that would scatter it. Some old window panes are thicker at the bottom, but not because glass flows. They were made uneven.',
    'Glass',
  ],
  'thing concrete': [
    'Cement is limestone and clay, burned at about 1,450 °C and ground to powder. When water is added, it does not dry but reacts: new crystals and a kind of glue grow around the pebbles and the sand, and lock them together. This goes on for a long time, so concrete gets harder with age. People use more of it than of anything else but water. Making cement gives off about 7 to 8% of all the carbon dioxide that we release.',
    'Concrete',
  ],
  'thing leaf': [
    'A leaf makes food out of light. Chlorophyll catches the light, and its energy takes water apart. The oxygen goes into the air, and the hydrogen helps to turn carbon dioxide into sugar. The air gets in through tiny pores, which also let water out. A leaf is green because chlorophyll takes mostly red and blue light and leaves the green. Nearly all our food, and the oxygen that we breathe, comes from this.',
    'Photosynthesis',
  ],
  'thing grass': [
    'A blade of grass grows from its foot, not from its tip. So it does not mind being grazed or mown. It is stiff because of cellulose, long chains of sugar that lie side by side and hold on to each other. We cannot digest it. Cows can, with the help of microbes in their stomachs. Wheat, rice and maize are grasses as well, and they feed much of the world.',
    'Poaceae',
  ],
  'thing petal': [
    'A petal is a sign for insects. Its colour comes from a pigment in the sap of its cells, which swallows some of the light and sends back the rest. The same pigment can look red, violet or blue, depending on how sour the sap is. The cone shape of the cells makes the colour deeper, and gives a bee something to hold on to. Many flowers also have patterns in ultraviolet, which bees see and we do not.',
    'Petal',
  ],
  'thing hair': [
    'The hair that you see is dead. It grows only at its root, in the skin, by about a centimetre a month. There its cells fill up with keratin, a protein that is twisted into ropes, and then they die. Bonds between sulphur atoms tie the ropes together. A perm opens these bonds and closes them again in another shape. Grains of melanin give hair its colour. When the root makes no more of it, the hair grows out grey or white.',
    'Hair',
  ],
  'thing blood': [
    'Red blood cells carry oxygen from the lungs to every part of the body. They are flat discs with a dent on each side, and bend to get through the narrowest vessels. In mammals they throw out their nucleus, which leaves more room for haemoglobin. Each one lasts for about 120 days, and the body makes about two million new ones every second. The iron in haemoglobin holds the oxygen, and gives blood its colour.',
    'Red blood cell',
  ],
  'thing white': [
    'White blood cells defend the body. A T cell feels its way over other cells, and looks for bits of a virus or other signs of trouble. Each T cell fits only a few shapes, but there are many millions of different ones. Some kill cells that are ill, and others call for help. After an infection a few of them stay for years and remember it. Vaccines work because of that memory: they show the body what to look for, without the illness.',
    'T cell',
  ],
  'thing brain': [
    'Nerve cells send signals down their branches as electricity, and hand them on to the next cell with messengers. Each cell is joined to thousands of others. No single one knows anything: what we see, feel and remember lies in which cells are joined, and how strongly. When we learn, those links change. Parts of the brain have their own jobs, such as seeing, speaking or moving. How all of this becomes a thought is still one of the great open questions.',
    'Human brain',
  ],
  'thing heart': [
    'The heart is two pumps in one. The right half presses blood through the lungs, where it takes up oxygen, and the left half presses it through the rest of the body. Four valves make sure that it only flows one way, and their closing is the sound that a doctor hears. A small patch of cells sets the beat with a pulse of electricity. In every muscle cell the same thing follows: threads of myosin pull on threads of actin, and the cell gets shorter.',
    'Heart',
  ],
  'thing lung': [
    'Every cell in the body needs oxygen, and has to get rid of carbon dioxide. The lungs are where the blood trades one for the other. They have no muscle to breathe with: the diaphragm and the ribs widen the chest, and the air flows in by itself. It goes through tubes that fork again and again, and ends in millions of tiny sacs with walls so thin that gases simply pass through. Slime and beating cilia keep the way clean.',
    'Human lung',
  ],
  'thing kidney': [
    'The kidneys keep the blood as it should be. In about a million tiny filters, the pressure of the blood squeezes out water with everything small that is dissolved in it. Blood cells and proteins stay behind. Then the fluid runs through long, thin tubes that take back what the body still needs: nearly all of the water, sugar and salt. What is left is urine. If both kidneys fail, a machine has to clean the blood, or the kidney of somebody else.',
    'Kidney',
  ],
  'thing apple': [
    'Rot is somebody else eating. A picked apple is still alive: its cells breathe, use up their sugar and slowly grow old. Its skin keeps most guests out. But through a bruise, a hole or the open end of the core, spores of mould get in. The mould takes the walls of the cells apart with enzymes and drinks what flows out. Yeasts follow and turn sugar into alcohol, and bacteria turn that into vinegar. Worms and insects take the rest, and what was an apple becomes food for the next tree.',
    'Decomposition',
  ],
  'thing barrel': [
    'Water is odder than it looks. Its molecules are slightly negative at the oxygen and slightly positive at the hydrogen, so they cling to each other. That is why it forms drops, climbs up inside plants, and takes so much heat to boil. Ice is lighter than water, so lakes freeze from the top, and fish live on below. Rain water in a barrel does not stay empty for long: wind and dust soon bring algae and bacteria.',
    'Properties of water',
  ],
  'thing fence': [
    'Wood is mostly dead cells: long tubes that once carried water up the tree and held it upright. Their walls work like reinforced concrete. Threads of cellulose take the pull, and lignin between them takes the pressure. In spring a pine grows wide tubes, and in late summer narrow ones, which makes one ring for each year. A hard year leaves a thin ring. By comparing the rings, one can tell when the tree of an old beam was cut.',
    'Wood',
  ],
  'thing heap': [
    'In compost, bacteria and fungi eat what is left of plants, and breathe out carbon dioxide. They work so hard that a good heap can reach 60 °C inside, which kills many weeds and germs. What remains is dark humus, which holds water and food for new plants. Every bacterium is full of ribosomes. They read the plan in its genes and build proteins from it, piece by piece. Every living thing has them, and so do you.',
    'Compost',
  ],
  'thing panel': [
    'A solar cell turns light straight into electricity. Traces of another element are mixed into its silicon. On one side it is one that brings an electron too many, and on the other side one that brings one too few. Where the two sides meet, an electric field forms. Light knocks electrons loose, the field pushes them to one side, and a current flows. Common panels turn about a fifth of the light into electricity. The rest mostly becomes heat.',
    'Solar cell',
  ],

  // --- Atoms ---------------------------------------------------------------
  'atom H': [
    'The lightest atom, and the most common one: about three quarters of all ordinary matter is hydrogen. Most of its nuclei are as old as the universe, and formed in its first moments. Stars shine by turning it into helium. On Earth most of it is in water and in living things. It has a single electron, which it usually shares with a neighbour.',
    'Hydrogen',
  ],
  'atom C': [
    'Carbon can hold on to four neighbours at once, and to other carbon atoms as well. So it forms chains, rings and nets without end, and all the life that we know is built on it. By itself it is soft graphite or hard diamond, depending only on how the atoms are joined. It is made in old stars, out of three nuclei of helium. Plants take it from the air as carbon dioxide, and we get it from them.',
    'Carbon',
  ],
  'atom N': [
    'Nearly four fifths of the air is nitrogen, in pairs of atoms that hold on to each other very tightly. Living things need it for their proteins and their DNA, but only some microbes, and lightning, can part these pairs. For about a hundred years factories have done it too, to make fertiliser. About half of all people live on food that was grown with it.',
    'Nitrogen',
  ],
  'atom O': [
    'Oxygen takes electrons from almost anything. That is what burning, rusting and breathing have in common, and all three give off energy. A fifth of the air is oxygen, but only because plants and algae keep making it. For about the first two billion years of the Earth there was hardly any. It is also the most common element in the crust of the Earth, bound in rock.',
    'Oxygen',
  ],
  'atom Na': [
    'Pure sodium is a soft, silvery metal that reacts so strongly with water that it can catch fire. It has one electron in its outermost shell, and gives it away easily. What is left is calm, and dissolves in water. Rivers have washed it out of the rocks for billions of years, which is one reason why the sea is salty. Nerves send signals by letting sodium into their cells. It also gives many old street lamps their yellow light.',
    'Sodium',
  ],
  'atom Mg': [
    'A light metal that burns with a bright white flame. In plants there is one atom of it in the middle of every molecule of chlorophyll, so without it there would be no green leaves. We need it too: hundreds of our enzymes work only with magnesium. It is made in heavy stars, and thrown out into space when they explode.',
    'Magnesium',
  ],
  'atom Al': [
    'Aluminium is the most common metal in the crust of the Earth, and yet it was once dearer than gold, because it holds on to oxygen so tightly. Since 1886 it has been won with electric current, and has become cheap. Air does not eat it away, because it covers itself with a thin, tight skin of oxide. In rock it often takes the place of silicon. To melt down old aluminium takes only about a twentieth of the energy of making it new.',
    'Aluminium',
  ],
  'atom Si': [
    'After oxygen, silicon is the most common element in the crust of the Earth. Most rocks, sand and clay are built from groups of one silicon atom and four of oxygen. Pure silicon conducts electricity only a little, but traces of other elements change that a lot. So it can be made into tiny switches, billions of them on one chip. Computers and solar cells both rest on that.',
    'Silicon',
  ],
  'atom P': [
    'Phosphorus is in every living cell. It joins the letters of DNA into a chain, and it is in the molecule that carries energy around the cell. Bones and teeth are full of it. The alchemist Hennig Brand found it in 1669 in urine, while he was looking for a way to make gold, and saw it glow in the dark. Fields need it as fertiliser, and only a few countries have much of it in the ground.',
    'Phosphorus',
  ],
  'atom S': [
    'People have known sulphur since ancient times, as yellow crystals near volcanoes. In living things it is in two of the twenty building blocks of protein. Pairs of sulphur atoms tie proteins into shape, and that makes hair and horn tough. Sulphur is also behind the smell of onions, garlic and rotten eggs. In a tyre it links the long molecules of rubber, so that it is springy and not sticky.',
    'Sulfur',
  ],
  'atom Cl': [
    'Pure chlorine is a poisonous, yellow-green gas that takes an electron from almost anything. Once it has one it is calm chloride, as in salt. Our blood is full of that, and so is the acid in our stomach. A little chlorine in drinking water kills germs, which has saved a great many lives since the early 20th century. More than half the weight of the plastic PVC is chlorine.',
    'Chlorine',
  ],
  'atom K': [
    'A soft metal that reacts with water even more strongly than sodium does. In living things the two are partners: cells keep potassium inside and sodium outside, and nerves send signals by letting them change places. Plants need a lot of it, so it is in most fertilisers. A tiny share of all potassium is radioactive. Its decay helps to keep the inside of the Earth hot, and makes bananas, and us, very slightly radioactive.',
    'Potassium',
  ],
  'atom Ca': [
    'Calcium makes things hard: bones, teeth, shells, limestone and cement. Sea creatures take it out of the water to build their shells, and over millions of years those have piled up into whole mountains of limestone. In our body it is a signal too. When a little calcium is let into a muscle cell, the muscle pulls. That happens with every beat of the heart.',
    'Calcium',
  ],
  'atom Mn': [
    'Manganese can give away several electrons one after the other, and take them back. Plants make use of that: four manganese atoms together collect what it takes to split water, step by step. Nearly all the oxygen in the air was made in this way. People put most of their manganese into steel, to make it tough, and some of it into batteries. Our body needs traces of it.',
    'Manganese',
  ],
  'atom Fe': [
    'The nucleus of iron is one of the most tightly bound of all, so a star gains nothing by fusing it. When the core of a heavy star has turned into iron, it collapses, and the star explodes. Much of the iron in space comes from exploding stars. The core of the Earth is mostly iron, and it makes the magnetic field that moves a compass. In our blood iron carries the oxygen.',
    'Iron',
  ],
  nucleus: [
    'In 1911 Ernest Rutherford worked out that atoms must have a nucleus. His helpers had shot particles at a thin foil of gold, and a few of them bounced back. So nearly all the mass had to be in one tiny spot. If an atom were as large as a football field, its nucleus would be like a grain of sand in the middle. The protons in it push each other away, but the strong force, which only reaches that far, holds them together.',
    'Atomic nucleus',
  ],
  proton: [
    'The number of protons in an atom decides which element it is. The three quarks of a proton make up only about 1% of its mass. Nearly all the rest is energy: that of their motion, and of the gluons that hold them. By Einstein’s E = mc², energy has mass too. So most of what you weigh is really energy. Nobody has ever seen a proton fall apart, though people have watched huge tanks of water for it for decades.',
    'Proton',
  ],
  neutron: [
    'James Chadwick found the neutron in 1932. It has no charge, so no nucleus pushes it away, and it can get inside. Nuclear power works by that. In a nucleus, neutrons help to hold the protons together. A neutron on its own lasts for about 15 minutes, and then turns into a proton, an electron and an antineutrino. When a heavy star collapses, a ball of neutrons only about 20 km wide can be left: a neutron star.',
    'Neutron',
  ],
  'up quark': [
    'Murray Gell-Mann and George Zweig thought of quarks in 1964, to bring order into the many particles that had been found. A few years later, electrons that were shot at protons bounced off something small inside. The up quark is the lightest of six kinds. With down quarks and electrons it makes up all the atoms there are. The other four kinds are heavier, and fall apart almost at once.',
    'Up quark',
  ],
  'down quark': [
    'The down quark is a little heavier than the up quark. So a neutron, which has two of them, is a little heavier than a proton. Much hangs on this small difference. If it were the other way round, protons would fall apart, and there would be no hydrogen, no water and no stars like the Sun. A down quark can turn into an up quark, and that is what happens when a neutron turns into a proton.',
    'Down quark',
  ],
  electron: [
    'J. J. Thomson found the electron in 1897. It was the first particle known to be smaller than an atom. How atoms share, give and take electrons is all that chemistry is about. Electrons on the move are an electric current, and when they drop to a lower level in an atom they give off light. An electron weighs about 1,800 times less than a proton. In an atom it is spread out like a wave, and only when it is measured does it turn up in one place.',
    'Electron',
  ],

  ...LANDMARKS,
};
