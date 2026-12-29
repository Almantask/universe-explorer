# universe-explorer

Zoom from the whole observable universe down to a front door, and on into a grain of salt, a leaf or a hair until a single atom fills the screen, and into that down to its quarks, in the browser, without a cut.

**Status: Phase 26.** It shows how the universe, the Milky Way, the Solar System and the Earth became what they are, forwards and backwards, goes to whatever matters most at each step, and tells why it happened. It speaks English and Lithuanian, explains what you click, tells facts about wherever you are, and shows how things move. You can also explore it in a spaceship. Everything along the way is real: eleven million galaxies and quasars, sixty million stars (or 257 million, see [below](#rebuild-the-star-and-planet-data)) and 6,127 planets that go round them, our own planets, 15 of their moons, Pluto, Ceres and two asteroids, each where it has been measured to be, and Earth with its terrain, imagery and buildings. All of them have maps put together from what spacecraft saw, and ten worlds besides Earth have their measured mountains and craters. Buildings stand on their real outlines everywhere, as high as the map says, with a roof read from the photo of it. Their windows, doors and balconies are made up, in the way that is usual in that part of the world. Some things are illustrations, and say so: the Milky Way beyond the stars around us, the stars inside other galaxies, what planets of other stars look like, the faces of stars, auroras, the homestead with the things to zoom into, and the inside of atoms. Inside those things are real scans, and atoms that lie where they were measured in something else of the same kind. See [PLAN.md](PLAN.md).

## Run it

Needs Node 20.19+ or 22.12+.

```sh
npm install
npm run dev        # http://localhost:5180
```

| Control | Does |
|---|---|
| `/` or the search box | Find anything and fly to it |
| Scroll, pinch or the slider | Zoom |
| Drag | Turn around the focus, or look around while flying. Not in the ship, where only the stick turns |
| `W` `A` `S` `D` | Fly, at a speed that suits the surroundings: in a second, up to ten times the distance to the nearest thing over the ground, about twice that distance between the planets, and more and more of it among the stars and galaxies |
| `Q` / `E` | Down / up. Touch the ground to walk, press `E` to take off |
| `Shift` | Go faster |
| `V` or *Ship* | Get into a spaceship, or out again with *1st person* |
| `J` or *Lightspeed* | In the ship, go to the end of its course at once, or stop on the way |
| Click | Ask what something is, how it works, how much of it is real and who measured it. Beside everything, it is about whatever is nearest |
| Double-click | Focus on a planet, star, galaxy, building, spot on the ground, atom or particle |
| `I` | Ask about the focus. Its name in the panel does the same |
| `L` or the chain at the top | Copy a link to exactly this view |
| `Esc` | Close the card about something, or else let go of the focus |
| `H` | Return to the starting view |
| `N` | Near the ground, make it always night, or always day, whatever the time. Press it again for the light as it is then |
| `C` | Show or hide the constellations |
| `F` or *Facts* | Show facts about wherever you are, one after the other, or stop that |
| `M` or ❚❚ beside the pace | Where something moves, stop it or let it go on. The pace itself opens an explanation |
| `B` or *History* | See how the universe, the Milky Way, the Solar System or the Earth came to be, or leave that again |
| `U` or ⌄ in *History* | Leave only the view and a small bar, or show everything again |
| `T` or ▸ at the top | Let time run, or stop it. In *History*, that of what it shows |
| The time of day at the top | Choose the hour and the day, how fast time runs and which way, and the light near the ground |

With the view focused, `+` and `-` also zoom and the arrow keys turn.

On a phone or tablet, drag to turn, pinch or hold `+` or `−` to zoom, tap to ask and double-tap to focus. *Zoom in* and *Zoom out* do the same with one thumb: hold them to go faster and faster. *Fly* brings a stick to move with, and then the two buttons bring you closer to whatever is ahead or away from it, off the ground too. *Stop* goes back to turning around whatever is in the middle.

A phone starts with as much of the view as possible. *Help* shows what the gestures do, what is real in the view and whose data it is, and hides it all again. The ☰ button holds *Universe*, *Earth*, *Molecules* and *History*, and the chain that copies a link.

### In a spaceship

*Ship* puts a cockpit around you, on any screen. The stick turns the ship, and dragging over the glass does not, so that a touch never throws it off course. The lever sets its speed until you pull it back, and the screen below the radar shows how far away its goal is and how fast it goes. The switches and dials that fill a wide screen are only there to look at. All the way up, the planets are a few seconds apart, and so are the galaxies once the ship has gathered speed. Halfway is for looking around. The ground does not end the flight. While you are in it, whatever would normally fly you somewhere only sets the course: the search box, *Set course* on a card, a double-click or double-tap, and the places at the top.

The orange dot on the radar is where the course leads. In the middle is straight ahead and at the edge is right behind, so pushing the stick towards the dot turns the ship to it. A mark in the window shows the same place, or at the edge which way it is. *Lightspeed* does all of the flying in a few seconds, with stars streaking past. That part is made up: nothing goes faster than light, and the streaks are not real stars. They stay away if your device asks for less motion.

Something is in the way in many places, and it depends on where you are:

| Where | What |
|---|---|
| Around Earth, from 500 km up | Satellites and old rockets |
| The Moon, Mercury, Venus, Mars | Meteor showers |
| Jupiter, the belt between it and Mars, Ceres, Vesta, Bennu, planets of other stars | Asteroids |
| Saturn, Uranus, Neptune, and Enceladus, which feeds a ring | Blocks of ice |
| The Sun, Pluto and Charon, and beyond Neptune | Comets |

Close to the ground of a planet or moon, Earth too, there is nothing, and no aliens come either. Things are lit by the real Sun, by the light that the nearest planet throws back, and by the lamps of the ship.

Whatever is about to hit the ship is a red dot on the radar, so steer away from it. With the lever far up, the ship is faster than any of them, so it can also catch up with a distant meteor: keep steering towards it. At half speed it flies along beside it. A hit shakes the ship, cracks the glass for a few seconds and lets a phone hum. Pull the lever all the way back and nothing hits you. Once in a while, about every four minutes of flying, aliens come to have a look. All of this is made up, and only there in the ship. In 1st person there are no obstacles, no hits and no aliens: that is for exploring what is real. If your device asks for less motion, nothing shakes and no sparks fly.

### What moves

In space, everything goes on as it really does, only faster. How fast is written at the bottom left, and changes with what fills the view:

| In view | Moves | Up to |
|---|---|---|
| A planet, moon or small world | It turns, and day and night go over it. Auroras glow around the poles of the Earth | A week a second |
| The Earth and the Moon | The Moon goes round | 6 hours a second |
| Another moon and its planet | The moons go round | A day a second |
| The Solar System, or the planets of another star | The planets go round | Half a year a second |
| The Sun or another star | Its face boils, with cells as large and as lasting as its size and temperature make them, and spots go round with it. One that turns fast is flattened, and darker around its equator | A month a second |
| The Milky Way or another spiral galaxy | It turns | 5 million years a second |

Press the pace to read why it moves like that, and what is left out or made up. Everything holds still while you drag or zoom. Go down to the ground, and it is the same moment again as before.

A moment that you choose stands still: pick an hour or a date, press *Now*, or open a link that somebody sent you. ▶ beside the pace lets it run on from there. Nothing moves by itself if your device asks for less motion.

Small things move too, only slower than in truth, by as much as it says: atoms tremble as far as was measured, water flows as a simulation worked it out, red blood cells drift past each other, algae and a hunter covered with hairs swim, green bodies stream around in a leaf, and large molecules jostle in their crowds. The graphics card draws all of one kind at once, so that hundreds of them cost little. Solid things show how they break: salt along flat steps, glass in shells, iron in small bowls, and wood into threads of cellulose.

The scans are still pictures of something that is dead, dried or frozen. They show what went on in it while it lived: a heart beats, a lung breathes, cilia sweep, blood squeezes through a kidney, messengers cross a synapse, mould grows and rot spreads. How far and how fast was looked up in studies, and the page says how much it is slowed down or sped up and what is made up. Where nothing moves, as in stone, glass or dry wood, it says why.

### Facts

*Facts* shows one short fact after the other about wherever you are, also in the ship. There are 678 of them, about the Sun, the planets, moons and small worlds and their ground, stars, galaxies, constellations, cities, and every step on the way into the things under the microscope. Others are worked out for the very place and moment, such as how long light takes to get to you from there.

### Down to an atom, and into it

*Molecules*, under the search box beside *Universe* and *Earth*, leads to a homestead on a meadow 3 km north of Birštonas, with twenty-one things that open up. The meadow is real, and the homestead is made up. Five of the things are real as a whole: a human brain, heart, lung and kidney, and a rotten apple, each scanned with X-rays and cut open on the computer. It is only there once somebody asks for it: through *Molecules*, by searching for one of its things, or with a link to one.

Each thing has its name above it. Double-click one, or search for it, and keep zooming in, all the way to its atoms:

| Name | Where | Ends at | On the way |
|---|---|---|---|
| `Salt` | A salt shaker on the table | Sodium | A grain |
| `Sand` | In the sandpit | Silicon | A grain |
| `Iron` | The gate | Iron | The crystals in the metal |
| `Rock` | A boulder on the path | Potassium | Grains of granite, drawn in |
| `Concrete` | A slab of the path | Calcium | A real scan of cement |
| `Glass` | A cold frame | Silicon | Nothing: glass is the same all through |
| `Leaf` | A young maple | Magnesium | Real scans of a leaf, its cells and a chloroplast |
| `Grass` | The flower bed | Carbon | Real scans of a blade, and of the cells and a cell wall of another plant |
| `Flower petal` | The flower bed | Oxygen | A real scan of the cells of a petal |
| `Hair` | A slice of skin on a glass slide, on the table | Sulphur | A real scan of a hair of a mouse in its root, and its threads, drawn in |
| `Red blood cell` | A drop of blood on a plaster, on the table | Iron | Red cells in their measured shape, a real one of a mouse from inside, and human haemoglobin |
| `White blood cell` | The same drop | Carbon | A real scan of a human T cell and its nucleus, and DNA |
| `Rain barrel` | A drop on a leaf that floats in it | Oxygen | A real scan of an alga |
| `Wood` | The top of a fence post | Carbon | Real scans of pine cells and of a cell wall of poplar |
| `Compost` | A crumb of soil in the box | Nitrogen | Real scans of soil, bacteria and the inside of one, and a ribosome |
| `Rotten apple` | The same box | Calcium | A real apple that rotted in a store, then real pictures of a bruise, the cells and an empty cell of others, of blue mould, and of bacteria that make vinegar, and the enzyme they do it with |
| `Solar panel` | On its stand | Silicon | Tiny pyramids, drawn in |
| `Brain` | The bench | Nitrogen | A real human brain, twice sharper at one spot, then real scans of nerve cells of another person and of a synapse of a mouse, and a receptor |
| `Heart` | The bench | Magnesium | A real human heart, sharper at one spot, then the muscle cells of a mouse, and the motor in them |
| `Lung` | The bench | Magnesium | A real human lung, sharper at one spot, then the lining of an airway of another person, a tail of a sperm cell, which is built like a cilium, and a tube out of a cilium |
| `Kidney` | The bench | Chlorine | A real human kidney, sharper at one spot and sharper again, then the filters of two mice, and the collagen in them |

Click an atom to see its element and who found out where it is. Zoom out again, or hold `S` to back out and walk on. The badge says at each step whether that is a real measurement of another specimen (*stand-in*), worked out by a computer (*simulated*) or drawn in.

Any atom opens up too:

| From this far | You see |
|---|---|
| 0.2 nm | The cloud of electrons, worked out with quantum mechanics. One wave after the other stands out: balls, dumbbells, clover leaves, and those that hold the atom to its neighbours |
| 0.01 to 0.00001 nm | The nucleus, with as many protons and neutrons as the most common kind of that atom has. They rush about, and swap what they are |
| 3 fm, which is 0.000003 nm | One proton or neutron, with three quarks on a string of gluons, and pairs that come and go |
| 2 am, a thousand times closer | One quark. Double-click an electron in the cloud to end there instead |

The cloud of electrons is worked out by a computer, and the rest is an illustration and says so, because nobody can take a picture of it. The numbers and sizes were measured. Quarks and electrons are the end: nobody has found that they have a size or are made of anything. `Electron`, `Nucleus of an atom`, `Proton`, `Neutron` and `Quark` can be searched for as well.

### Search

Type the name of a planet, star, constellation, galaxy or town, or coordinates such as `54.6, 24.03`. Planets of other stars are in there too, such as `TRAPPIST-1 e`, and so are 8,500 places on planets, moons and small worlds, such as `Olympus Mons`, `Kraken Mare` on Titan or `Occator` on Ceres. Stars also go by their other names and numbers: `Alpha Centauri`, `61 Cygni`, `HD 10700`, `HIP 8102` or `Gaia DR4 5853498713190525696`. So do galaxies: `Andromeda`, `M31` or `NGC 224`. There are ten great clusters and groups too, such as the `Virgo Cluster`. The arrow keys move through the list, `Enter` goes there and `Esc` closes it. A constellation is shown behind Earth, as it looks from here. Nothing you type leaves the browser.

### Explanations

The card about anything you click has a part called *Explained*: what it is, how it works or came to be, and why that matters. There are 109 of them, about the planets, moons and small worlds, kinds of stars and galaxies, the twenty-one things to zoom into, atoms and what is inside them, buildings and the ground. Each is a few sentences long and links to a page of Wikipedia that says more.

### English and Lithuanian

*EN LT* beside the search box switches the whole page at once, without losing the view. The browser remembers what you chose. On the first visit the page follows the language of your browser: Lithuanian if it asks for that before English, and otherwise English. The search box takes names in both, such as `Saturnas` or `Saturn`, and a link opens in the language of whoever opens it. Only the credits that data providers ask for stay as they worded them.

### What is real

The badge at the top right, or behind *Help* on a phone, says whether the current view is real, partly drawn in or an illustration, and names whoever supplied the data in it. Click anything for a card with the same about that one thing. *All credits* lists every source and its licence.

The bar above the panel shows a round length. The view has depth, so the bar is right at one distance only: that of the focus, or while roaming that of the nearest thing.

### Share a view

The chain at the top copies a link. That gives an address that reopens the same view: the same thing from the same angle and distance, at the same moment, with the same settings. It also works while flying or walking. Links name stars by their catalogue number and galaxies by their place, so they should survive an update of the data. A link holds the exact spot you look at, so think before sharing a view of your own home.

### Go anywhere on Earth

Put a place at the end of the address. No API keys are needed, but the map pictures come from the internet.

| Address | Goes to |
|---|---|
| `#amsterdam` | The Rembrandt House. This is also the default |
| `#vilnius` | The House of Signatories |
| `#birstonas` | St Anthony's Church |
| `#plunge` | The Oginski Palace |
| `#microscope` | The homestead with the things to zoom into |
| `#27.9881,86.925,9000` | Latitude, longitude and, if you like, a distance in metres: here, 9 km from the top of Everest |

Wherever there are houses, they stand there: more than two billion are on the map. Each has its real outline, and its real height where somebody measured it. The aerial photo of its roof says whether it is flat or slopes and which way the ridge runs, and lies on top of it. The rest is made up in the way that is usual there: brick fronts with white windows in Amsterdam, mansards in Paris, plaster and tin roofs around Vilnius, flat roofs with water tanks in Cairo. The same house always looks the same. Click one to see what is known about it and what is a guess.

### Pick a moment

The Sun, moons, planets and small worlds stand where they are when you open the page. Moons other than ours are off by up to a degree or so, as seen from their planet. Press the time of day at the top for everything about it: a slider over the day, in the colours that the sky has then, buttons for sunrise and sunset, the date, and how fast time runs and which way. All of it goes by the clocks of the place you look at. In space, it goes by your own. Seen from space time already runs, until you choose a moment. A link can hold a moment too: put it before the place. `?time=2027-08-02T08:49Z#36.72,-4.42,30` is Málaga in the middle of the total solar eclipse of 2027: look east. Any time from 1700 to 2200 works, though nobody knows where Bennu will be after its close pass by Earth in 2135. The stars are shown as they are in 2027 and always stay put.

Near the ground there is day and night too. The colours of the sky are worked out from how air scatters the light of the Sun where it stands at that moment: blue by day, yellow and red where it sets, and a last glow while the stars come out. In the evening windows light up one after the other, and most go dark again during the night. A full Moon makes a blue night a little brighter, and an eclipse of the Sun darkens the day. If you would rather have it light all the time, choose *Always day*.

### From the Big Bang to today

*History* beside *Molecules* takes the view of the galaxies back to the first trillionth of a second, and lets time run from there to now. Drag the slider to any moment, play it forwards or backwards, or step from chapter to chapter. Glowing fog cools down, clears after 370,000 years and fades. In the dark, matter gathers into threads and knots. Then galaxies light up, and their light clears the gas between them, bubble by bubble. They go along with the matter, now and then flare up as quasars, and end up where they have been measured. Whichever way you get to a moment, it looks the same.

The view leaves out that space itself has grown, because then you can see what forms. The bar tells how large it all really was at that moment. *Show space growing* puts the growth in, but then there is little to make out in the first 2 billion years.

What is real:

- The age, the heat, the width and the colour of the glow are worked out from the universe that Planck measured.
- Matter within about 740 million light-years follows gravity from a beginning that leads to the clusters that are there today. That beginning is worked out from [CSiBORG](https://doi.org/10.5281/zenodo.5851241), whose authors reconstructed our neighbourhood from 69,000 galaxies. The Virgo, Coma and Perseus clusters form within 20 million light-years of their places. Lumps smaller than about 25 million light-years are made up.
- Within about 240 million light-years, matter is recorded 64 times as finely. That shows more of the web when you zoom in, but those smaller lumps are the made-up ones.
- Where the gas between galaxies cleared first is worked out from how matter was spread ([Battaglia et al. 2013](https://arxiv.org/abs/1211.2821)), and when from what [Planck measured](https://arxiv.org/abs/1807.06209). Nobody has seen it yet.
- How brightly quasars shone at each time is [measured](https://arxiv.org/abs/1507.07678). Which galaxies flare up, when, and for how long is made up. They are drawn far larger than they would look.
- Farther out, the matter is made up too, and galaxies light up without moving, because nobody knows how they moved.
- Which galaxy lit up when is made up, but how many had at each time follows the [measured history of stars](https://doi.org/10.1146/annurev-astro-081811-125615). The very first are drawn brighter than they were, or you would miss them.
- Nobody can see most of this matter, so its colours are made up: blue where there is little, then violet and orange. The ripples in the fog are made up as well, and far stronger than they were.

You cannot zoom in further than to 33 million light-years while it is open, because the recording is no finer. For what happened inside our galaxy, there are three histories of their own.

**The view goes along.** In every history it zooms, turns and moves on by itself to what matters most just then, and always gets there as a chapter begins. For a moment of the slider it is always the same view. Turn or zoom it, and it is yours until the next chapter, or for as long as you like with *Follow* switched off. If your system asks for less motion, the view fades over instead, and nothing starts by itself.

**Every chapter tells what happens, and why.** *Read along* stays at each one for as long as it takes to read both without any hurry, in the language shown. That takes 4 to 10 minutes for a whole history. You can also have it in 5 minutes, or in 90 or 30 seconds: then there is no time to go near anything, and you see all of it from far away. While it plays and you do not move, only the view and the words are left. On a phone, *why* takes the place of *what* halfway through, or when you tap *Why?*.

A link holds the moment: `?age=3.5e9` is 3.5 billion years after the Big Bang, and `?age=3.5e9&space=growing` shows how space grew.

The arrow in the corner of the panel, or `U`, folds everything away but the view and a small bar with the age. That works in every history. The arrow on the bar, `U` or `Esc` brings it all back.

### How the Milky Way formed

*Milky Way* in *History* shows our own galaxy from 200 million years after the Big Bang on, in 11 chapters. Gas streams in and lights up. Small galaxies fall in and are torn apart, a thick disc forms, then a thin one with a bar and arms. It ends with the picture of the Milky Way that the page always shows.

This is an illustration, not a recording. What is real in it:

- When it happened: the [first thick disc](https://arxiv.org/abs/2203.12110) 13 billion years ago, [Gaia-Enceladus](https://arxiv.org/abs/1806.06038) 11 billion years ago, the [bar](https://arxiv.org/abs/2311.00035) 8 billion years ago, and more new stars than usual [5.7, 1.9 and 1 billion years ago](https://doi.org/10.1038/s41550-020-1097-0). Whether the Sagittarius Dwarf set those off is still debated.
- How fast stars go round, 229 kilometres a second. The Sun has gone round about 20 times.
- Where the Sagittarius Dwarf and the Large Magellanic Cloud are today, and [how they move](https://arxiv.org/abs/2009.10726). Their paths are worked back from that with simple gravity, so they are less certain the further back you go.

Made up are the streams of gas, the paths and shapes of all other galaxies that join, when each dot lights up, and what the arms looked like in the past.

### How the Solar System formed

*Solar System* in *History* starts when a cold cloud begins to fall together, a little over 4.567 billion years ago, and has 12 chapters. The Sun lights up in a disc of dust. Jupiter clears a gap, the gas goes, small worlds crash together, one of them hits the Earth and the Moon forms. At the end, each planet is where it is right now.

This is an illustration too. What is real in it:

- The times: the [oldest grains](https://arxiv.org/abs/2404.15715) are 4,567.3 million years old, [Jupiter](https://doi.org/10.1073/pnas.1704461114) was as heavy as 20 Earths within a million years, [Mars](https://www.nature.com/articles/nature10077) had half its size within two million, and the [gas was gone](https://cfa.harvard.edu/news/lifetime-solar-nebula) after about four. A [crystal](https://ui.adsabs.harvard.edu/abs/2001Natur.409..175W/abstract) from Australia tells of water 4.4 billion years ago.
- The Sun shone [less at first](https://arxiv.org/abs/astro-ph/0010346), with two thirds of today's light.

Not known is when exactly the Moon formed: 50 to 150 million years after the beginning, drawn at 70. The same goes for when the [large planets moved](https://arxiv.org/abs/2404.14982), within the first 100 million years. Which small worlds there were, and all paths, are made up. The planets are drawn far too large, and go round far slower than they would at this pace: the Earth has gone round billions of times. The stars behind are those of today.

Links hold these too: `?age=2.8e9&history=milky-way` is 2.8 billion years after the Big Bang, and `?age=7e7&history=solar-system` is 70 million years after the cloud began to fall together.

### How the Earth got its shape

*Earth* in *History* starts 4.54 billion years ago, when the Earth had most of its size, and has 24 chapters. Rocks from space rain on the molten Earth, a whole world hits it, and the Moon forms from what is thrown up. Steam rains down and becomes a sea. Land rises, the sky turns orange and then blue, ice covers everything twice, continents meet and part, forests spread, a rock from space ends the time of the dinosaurs, and ice ages come and go.

What is real:

- **The last 540 million years:** land, sea and mountains are from [maps by Scotese and Wright](https://doi.org/10.5281/zenodo.5460860), one for every 5 million years. Between two of them, land is carried along with [its plate](https://doi.org/10.5281/zenodo.7994000). The older a map, the less certain it is, and how far east or west land was is not known for the oldest.
- **From 1.8 billion years ago until then:** where the continents were is from a [study of the magnetism in old rocks](https://doi.org/10.5281/zenodo.13628813). Their coasts and mountains are made up.
- **Before that:** only the dates are measured. All land is made up.
- **When there was ice:** [Snowball Earth](https://doi.org/10.1126/sciadv.1600983) from 717 to 660 million years ago and once more after it, and the ice ages since. The ice is drawn up to a line of latitude, which is rough.
- **The blow that made the Moon** is from a simulation of our own, with 45,000 pieces of rock and iron that push each other away and pull at each other. It shows the blow that [Canup 2004](https://doi.org/10.1016/j.icarus.2003.09.028) found to be the likeliest: a world with 13% of the Earth's mass that hits it slantwise, at 9 to 10 kilometres a second. How the Earth and that world bend, and where each piece flies, is as it came out of it.
- **The colours of today**, and of the last few million years, are what [NASA's satellites saw](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/).
- **How long a day was**, back to [2.46 billion years ago](https://www.uu.nl/en/news/distance-to-the-moon), and how far the Moon was.

Made up are the clouds and storms, the older colours of land, all that is smaller than some 30 kilometres, and how far plants had spread. So are the single rocks that hit the young Earth: that many did is known, but not when and where. The glowing disc around the Earth is made up too, because a simulation of ten hours cannot tell what became of it. Studies differ on how long it took to become the Moon: from hours to a century. That the sea was [green](https://doi.org/10.1038/s41559-025-02637-3) is what one study suggests. The two studies of where land was differ by some 26 degrees where one takes over from the other, 580 to 540 million years ago, so land seems to rush there. The splinters that the rock which ended the time of the dinosaurs threw up came down all over the Earth within hours, and the dark after it lasted years. Both are drawn over some 600,000 years, or they would be over before one could see them. The light always comes from behind you, so there is no night.

`?ago=66e6&history=earth` in a link is 66 million years ago.

### Use Google's 3D tiles

Google has photographed many cities in 3D, trees and all. *Google 3D* at the top right, or behind *Help* on a phone, swaps our own ground for theirs, if you have a key of your own for the [Map Tiles API](https://developers.google.com/maps/documentation/tile/3d-tiles). Google gives no such access to accounts with a billing address in the European Economic Area, and charges for heavy use. The key stays in your browser and is sent only to Google. This was tested with a stand-in for Google's server, not yet with a real key.

## Check it

```sh
npm run typecheck
npm test           # maths: frames, zoom, precision, roaming, the real sky, and walking among the real buildings
npm run test:e2e   # real rendering, in your installed Edge
```

Set `BROWSER_CHANNEL=chrome` to use Chrome for the browser tests. They answer all requests for map pictures themselves, so they need no network. They save a screenshot at each scale in `apps/web/test-results/stations/`.

## Get ready to rebuild data

Buildings, photos and heights of the ground are loaded as you look around, so no files for cities come with the app. The scripts for everything else need Python 3.10+:

```sh
python -m venv pipeline/.venv
pipeline/.venv/Scripts/python -m pip install -r pipeline/requirements.txt   # bin/python on Mac and Linux
```

Run them from `pipeline/` with that Python. `photo_regions.py` prepares the outlines of the countries whose own photos are used, and `sea_level.py` the height of the sea that Google's tiles need. `surfaces.py` prepares the brick, plaster and wood of the homestead, in `apps/web/public/surfaces.webp` (1 MB).

## Rebuild what is inside the things

The files are already in `apps/web/public/things/` (14 MB). Nothing of them loads before somebody comes near. To rebuild them, use the same Python and run these from the main folder, in this order:

| Script | Does | Takes |
|---|---|---|
| `pipeline/crystals.py` | Works out where the atoms are in salt, sand, iron, feldspar, calcium hydroxide, cellulose and silicon, and checks their distances and weight | Seconds |
| `pipeline/simulate.py glass`, and again with `sap` and `water` | Melts and cools a tiny block of glass, lets a molecule of pigment float in water, and stirs plain water | 10 to 15 minutes each |
| `pipeline/arrange.py haemoglobin`, and again with `chromatin`, `cellulose` and `ribosomes` | Downloads molecules and lays them side by side the way they lie in a cell | Seconds to 15 minutes each |
| `pipeline/molecules.py` | Packs all of these, and downloads and packs the proteins of leaf, hair, the four organs and the apple | Seconds |
| `pipeline/motion.py barrel`, and again with `petal` | Lets the water in the rain and in the sap of a petal move on, for the film of it | Minutes each |
| `pipeline/vibrations.py` | Works out the waves that run through crystals and glass when they are warm. Writes `apps/web/src/vibrations.json` | Minutes |
| `pipeline/looseness.py` | Works out how loosely each atom of a large molecule is held, after `pipeline/molecules.py` | Seconds |
| `pipeline/electrons.py` | Works out the waves of the electrons in each kind of atom, and checks them against reference data. Writes `apps/web/src/electrons.json` | Seconds |
| `pipeline/things.py cement`, and again with `leaf`, `grass`, `petal`, `hair`, `blood`, `white`, `barrel`, `fence`, `heap` and `panel` | Cuts the openings out of the scans, and draws what has none | Seconds to 5 minutes each |
| `pipeline/organs.py`, or with the name of one organ | Fetches the parts it needs of the scans of whole organs and of cells, makes the shape of each organ, and cuts the openings. Keeps about 15 GB in `data/` | Up to 10 minutes each. Needs up to 6 GB of memory |
| `pipeline/apple.py`, or with `shape` or `walls` | Fetches the slices of one rotten apple out of a file with 120 of them, makes its shape, and cuts the openings from pictures in articles and scans of bacteria. Keeps about 0.2 GB in `data/` | About 15 minutes |
| `pipeline/swimmers.py`, once, right after `pipeline/things.py barrel` | Takes the other algae out of the picture of the rain water, so that others can swim there | Seconds |
| `pipeline/bodies.py` | Measures the shapes of haemoglobin, of a bead of DNA, of a ribosome and of photosystem II, for the crowds of them. Writes `apps/web/src/bodies.json` | Seconds |

The scans for `pipeline/things.py` take up 9 GB. Put them here by hand:

| Folder in `data/phase8/` | What goes there |
|---|---|
| `cement/out/` | Slices 0300 to 0599 out of `PC.rar` from [Zenodo 2533863](https://zenodo.org/records/2533863), with the folder they are in |
| `leaf/out/` | `A_Acer-monspessulanum.zip` and `A_Calamagrostis-arundinacea.zip` from [Zenodo 3606064](https://zenodo.org/records/3606064), each unpacked into a folder of its name |
| `petal/` | [`Gilia_stellata.zip`](https://doi.org/10.6084/m9.figshare.5258662), as it is |
| `plant-cell/` | Every eighth slice from 1001 to 1817 of the low resolution images of [EMPIAR-12659](https://www.ebi.ac.uk/empiar/EMPIAR-12659/), named `1001.tif` and so on. One at a time: the archive turns away several at once |
| `chloroplast/` | Slices 64 to 66 of [EMPIAR-11831](https://www.ebi.ac.uk/empiar/EMPIAR-11831/) |

And these, another 2 GB, for the things that came later. The scans of blood cells are fetched by the scripts themselves:

| File in `data/phase9/` | What it is |
|---|---|
| `algae/000.tif`, `004.tif` and so on to `444.tif` | Every fourth picture `Pretilt-41_TLD-DHV_q1_x01_y01_s0001.align….tif` of [EMPIAR-11275](https://www.ebi.ac.uk/empiar/EMPIAR-11275/), under its number at the end |
| `wood/pinus.zip` | `Pinus sylvestris-raw data.zip` from [Zenodo 16525101](https://zenodo.org/records/16525101) |
| `wood-afm/afm.zip` | `AFM files.zip` from [Zenodo 6487575](https://zenodo.org/records/6487575) |
| `soil/forest.zip` | The file with `forest` in its name from [Ag Data Commons](https://doi.org/10.15482/USDA.ADC/1524793) |
| `char/scan.tif`, `char/labels.tif` | `UT_RAW_RP73_normalised.tif` and `UT_RAW_RP73_labels.tif` from [Zenodo 24507062](https://zenodo.org/records/24507062) |
| `bacteria/23964.map.gz` | The map of [EMD-23964](https://www.ebi.ac.uk/emdb/EMD-23964) |

## Rebuild the star and planet data

The files are already in `apps/web/public/stars/` (201 MB, or 97 in a built copy, of which a visit to the night sky loads about 8), `apps/web/public/stars-more/` (313 MB, of which a view loads a few), `apps/web/public/planets/` (50 MB) and `apps/web/public/relief/` (106 MB), of which a visit to one world loads at most a few. To rebuild them, use the same Python and run these from `pipeline/`:

| Script | Does | Takes |
|---|---|---|
| `stars_fetch.py` | Reads about 5 GB from ESA and keeps 630 MB in `data/stars/` | Depends on your connection |
| `stars.py` | Turns that into tiles, after checking 21 known distances. Stop the development server first | About 3 minutes |
| `search.py` | Prepares the towns and star names for the search box, in `apps/web/public/search/` (2 MB). Run it after `stars.py` | Under a minute |
| `star_looks.py` | Works out the colours and temperatures of all kinds of stars, in `packages/layers/src/starScale.json` | Seconds |
| `bright_stars.py` | Prepares the spectra, sizes and turning of the stars one can see with the naked eye, and with `star_traits.py` what sets each apart, such as a companion. Run it after `stars.py` | Seconds |
| `dust.py` | Prepares the map of the dust between the stars, from 1.6 GB in `data/dust/` | Depends on your connection |
| `planets.py` | Downloads the maps of the giant planets | Seconds |
| `worlds.py` | Downloads the maps of Venus, the moons and the small worlds from USGS (3 GB, in `data/worlds/`) and cuts them into squares in `apps/web/public/planets/` | Depends on your connection |
| `orbits.py` | Fits the paths and turning of 14 moons, Ceres, Vesta and Bennu to JPL's orbits, and writes positions for the tests to compare with | Seconds, after a download of 1 GB |
| `exoplanets.py` | Prepares the planets of other stars. Run it after `stars.py` and `search.py` | Under a minute |
| `planet_names.py` | Prepares the names of places on planets, moons and small worlds for the search box | Seconds |
| `relief.py` | Downloads the measured heights of ten worlds (another 7 GB) and cuts them into `apps/web/public/relief/`. Name some to make only those | Depends on your connection |
| `stars_all_fetch.py` | Reads about 102 GB from ESA, only the columns needed, and keeps 8 GB in `data/stars-all/` | Depends on your connection |
| `stars_more.py` | Packs the next 50 million stars into `apps/web/public/stars-more/`. Run it after `exoplanets.py` | About 3 minutes, and 10 GB of free space |
| `reference.py` | Works out with astropy where 183 stars, the Sun, Moon and planets stand in the sky, for the tests to compare with | Seconds |

### All 257 million stars

The app comes with 60 million stars: the brightest, and every star within 1,000 light-years whose distance is known to within 5%, however faint. All 257 million with a usable distance take up 5 GB, too much for this repository or for GitHub Pages. To have them on your own machine, run this from `pipeline/` after the scripts above:

| Script | Does | Takes |
|---|---|---|
| `stars_all.py` | Packs them into `data/stars-deep/` (5 GB) | About 4 minutes, and 20 GB of free space |

`npm run dev` finds them there by itself, and then does without the 50 million in `stars-more`. For a published copy, put the three files of `data/stars-deep/` on any host that allows other sites to read them and answers range requests, and build with its address: `VITE_STARS_URL=https://…/stars-deep/`. The app reads only the pieces it needs.

## Rebuild the galaxy data

The files are already in `apps/web/public/galaxies/` (137 MB, or 89 in a built copy, of which the opening view loads about 6). To rebuild them, use the same Python and run these from `pipeline/`, after `stars_fetch.py`, whose list of constellations they need:

| Script | Does | Takes |
|---|---|---|
| `galaxies_fetch.py` | Downloads 1.6 GB from DESI, VizieR, OpenNGC and the Planck archive into `data/galaxies/` | Depends on your connection |
| `galaxies.py` | Turns the galaxies into tiles, after checking 12 known distances. Stop the development server first | About 80 seconds |
| `background.py` | Turns Planck's map of the oldest light into one picture | Under a minute |

## Rebuild the history of the universe

The files are already in `apps/web/public/history/` (91 MB, or 14 on a phone. They are only loaded when *History* is opened, and 34 of them only once you zoom in). To rebuild them, use the same Python and run these from `pipeline/`, with 8 GB of memory free. `cosmic_web.py check` needs the galaxies from above:

| Script | Does | Takes |
|---|---|---|
| `cosmic_web_fetch.py` | Downloads 275 MB into `data/cosmic-web/`: where the lumps of matter around us are today, in 101 versions by CSiBORG | Depends on your connection |
| `cosmic_web.py begin` | Works out what our neighbourhood was like at first, by trying again and again until gravity leads to what is there today | About 15 minutes |
| `cosmic_web.py run` | Lets gravity work from there to today, with 17 million particles, and keeps 12 moments of it | About 8 minutes |
| `cosmic_web.py near` | Does the same for what is near us, 64 times as finely | About 11 minutes |
| `cosmic_web.py check` | Checks where clusters formed, how fast matter became lumpy, whether 12 moments are enough, and whether both runs agree | About a minute |
| `cosmic_web.py pack` | Turns it into the files that the app loads | Under a minute |

The times are for four processor cores without a graphics card.

## Rebuild the history of the Earth

The files are already in `apps/web/public/earth-past/` (38 MB, or 16 on a phone, only loaded when that history is opened). To rebuild them, use the same Python and run these from `pipeline/`:

| Script | Does | Takes |
|---|---|---|
| `earth_past_fetch.py` | Downloads the maps and the plates into `data/earth-past/` | Depends on your connection |
| `earth_past.py` | Turns them into 223 maps, from 4.4 billion years ago to today, and how land moves from each to the next | About 3 minutes |
| `earth_past.py check` | Leaves out every other map of the last 540 million years, and checks that carrying land with its plate gets nearer to it than fading from one map to the next | Under a minute |
| `earth_today.py` | Downloads Blue Marble, the Earth of today, and makes the two pictures of it | Under a minute |
| `moon_impact.py run` | Lets a world as heavy as Mars hit the Earth, and writes down what happens in `data/moon-impact/` | About an hour on 4 cores |
| `moon_impact.py pack` | Makes the recording for the app from that | About a minute and a half |
| `moon_impact.py check` | Says how well energy and spin were kept, and how much went into orbit | About a minute |

## Deploy

Every push to `main` is type checked, unit tested, built and published to <https://almantask.github.io/universe-explorer/> by [pages.yml](.github/workflows/pages.yml). Pull requests get the same checks without publishing. The browser tests run only on your own machine, because GitHub's runners have no graphics card.

This needs one setting, once: **Settings → Pages → Source → GitHub Actions**.

## Layout

| Folder | Contents |
|---|---|
| `packages/engine/` | Nested frames from the universe to a quark, orbiting, flying, walking, steering a ship, layered renderer. No interface code |
| `packages/layers/` | Real things, and how the universe around us came to be. Earth: map tiles, terrain, photos, buildings, collisions, sky. Space: planet positions, maps and heights, planets of other stars, star tiles, galaxy tiles, the microwave background. Below a metre: crystals and their atoms |
| `apps/web/` | The page, controls, data sources, and the scene with its illustrated galaxies |
| `pipeline/` | Python scripts that turn open star, galaxy, planet and microscope data into the files the app loads |

## Data

Credits and terms for every source are in [DATA_LICENSES.md](DATA_LICENSES.md).
