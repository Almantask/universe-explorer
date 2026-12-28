/** The things to zoom into, and everything on the way down to their atoms. */

const BALLS = ['The balls and their colours are a convention. Necks join atoms that share electrons.', 'Rutuliai ir jų spalvos – tik susitarimas. Sąsmaukos jungia atomus, kurie dalijasi elektronais.'] as const;
/** Notes on atoms, which all end the same way. */
const ATOMS: Record<string, string> = {
  'Every atom is where X-rays found it, in another crystal of the same kind.': 'Kiekvienas atomas yra ten, kur jį rado rentgeno spinduliai kitame tokios pat rūšies kristale.',
  'Every atom is where X-rays found it, in another crystal of the same kind. Aluminium and silicon take turns in some places, and here the more common one is drawn.':
    'Kiekvienas atomas yra ten, kur jį rado rentgeno spinduliai kitame tokios pat rūšies kristale. Kai kur vietomis keičiasi aliuminis ir silicis, čia nupieštas dažnesnis iš jų.',
  'Glass has no pattern that repeats, so nobody can measure where each atom is. A computer melted a tiny block of quartz and cooled it down again, and this is what came out.':
    'Stiklas neturi pasikartojančio rašto, todėl niekas negali išmatuoti, kur yra kiekvienas atomas. Kompiuteris išlydė mažytį kvarco gabalėlį, vėl jį atvėsino ir gavo štai ką.',
  'Every atom is where it was measured, in another crystal of calcium hydroxide. The glue around it has no such order.': 'Kiekvienas atomas yra ten, kur išmatuotas kitame kalcio hidroksido kristale. Aplink esantys klijai tokios tvarkos neturi.',
  'The machine that splits water with light, here from a pea. Every atom is where an electron microscope found it. Only the first few layers at the opening are drawn.':
    'Mašina, kuri šviesa skaido vandenį, čia – iš žirnio. Kiekvienas atomas yra ten, kur jį rado elektroninis mikroskopas. Nupiešti tik pirmi keli sluoksniai prie angos.',
  'Long chains of sugar, side by side. Every atom is where it was measured, in a purer and larger crystal of cellulose.': 'Ilgos cukraus grandinės viena šalia kitos. Kiekvienas atomas yra ten, kur išmatuotas grynesniame ir didesniame celiuliozės kristale.',
  'Atoms in a liquid never stay in place. A computer let one molecule of a red pigment float in water. In a petal the pigment also carries sugars.':
    'Skysčio atomai niekada nestovi vietoje. Kompiuteris leido vienai raudono pigmento molekulei plaukioti vandenyje. Žiedlapyje prie pigmento dar būna prisijungę cukrų.',
  'Keratin of skin, a close relative of that of hair. Every atom is where X-rays found it in a crystal, where the molecules are packed in another way than in a hair.':
    'Odos keratinas, artimas plaukų keratino giminaitis. Kiekvienas atomas yra ten, kur jį rado rentgeno spinduliai kristale, o jame molekulės sudėtos kitaip nei plauke.',
  'Within a molecule every atom is where X-rays found it, in haemoglobin of a human. How the molecules lie beside each other comes from a computer. Hydrogen and the water in between are left out.':
    'Kiekvienas molekulės atomas yra ten, kur jį rado rentgeno spinduliai žmogaus hemoglobine. Kaip molekulės išsidėsčiusios viena šalia kitos, apskaičiavo kompiuteris. Vandenilis ir tarp jų esantis vanduo praleisti.',
  'Within each bead every atom is where X-rays found it. The way of the DNA from one to the next comes from a computer. Hydrogen and the water in between are left out.':
    'Kiekvieno karoliuko atomai yra ten, kur juos rado rentgeno spinduliai. Kaip DNR eina nuo vieno prie kito, apskaičiavo kompiuteris. Vandenilis ir tarp jų esantis vanduo praleisti.',
  'Molecules of water, each with two atoms of hydrogen and one of oxygen. They never stay in place. A computer let them move, as they do at 15 °C.':
    'Vandens molekulės, kiekvienoje po du vandenilio atomus ir vieną deguonies. Jos niekada nestovi vietoje. Kompiuteris leido joms judėti taip, kaip jos juda 15 °C temperatūroje.',
  'The ends of threads of cellulose, 18 molecules each. Within a thread every atom is where it was measured, in cellulose of a sea animal. How many molecules make up a thread of wood is still argued about, and how the threads stand is made up. What fills the gaps is left out.':
    'Celiuliozės siūlų galai, kiekviename po 18 molekulių. Siūlo atomai yra ten, kur išmatuoti jūros gyvūno celiuliozėje. Kiek molekulių sudaro medienos siūlą, dar ginčijamasi, o kaip siūlai stovi, išgalvota. Kas užpildo tarpus, praleista.',
  'A ribosome of the same kind of bacterium, a machine that builds proteins. Within it, atoms are where an electron microscope found them. Where each ribosome lies is made up. Hydrogen and all that swims in between are left out.':
    'Tokios pat rūšies bakterijos ribosoma – mašina, kuri gamina baltymus. Jos atomai yra ten, kur juos rado elektroninis mikroskopas. Kur kuri ribosoma yra, išgalvota. Vandenilis ir viskas, kas plaukioja tarp jų, praleista.',
  'Every atom is where X-rays found it, in another crystal of silicon. In a cell about one in a million is another element.': 'Kiekvienas atomas yra ten, kur jį rado rentgeno spinduliai kitame silicio kristale. Saulės elemente maždaug vienas iš milijono yra kito elemento atomas.',
  'This protein sits in the membrane of the cell that listens, cut open lengthwise here. When messengers arrive, a channel through its middle opens. Every atom is where an electron microscope found it. Where in the synapse it sits is made up.':
    'Šis baltymas yra klausančiosios ląstelės membranoje, čia perpjautas išilgai. Atkeliavus signalinėms medžiagoms, jo viduryje atsiveria kanalas. Kiekvienas atomas yra ten, kur jį rado elektroninis mikroskopas. Kurioje sinapsės vietoje jis yra, išgalvota.',
  'Myosin, in red, holds on to a thread of actin and pulls at it. Both are of a human heart. Every atom is where an electron microscope found it. How it lies in the opening is made up.':
    'Raudonas miozinas laikosi įsikibęs į aktino siūlą ir jį traukia. Abu yra žmogaus širdies. Kiekvienas atomas yra ten, kur jį rado elektroninis mikroskopas. Kaip visa tai guli angoje, išgalvota.',
  'One of the nine double tubes in a cilium, of a human airway. It is cut open lengthwise, so that you look in. Every atom is where an electron microscope found it.':
    'Vienas iš devynių dvigubų žmogaus kvėpavimo takų blakstienėlės vamzdelių. Jis perpjautas išilgai, kad matytųsi vidus. Kiekvienas atomas yra ten, kur jį rado elektroninis mikroskopas.',
  'The ends of threads of collagen, which the mat is woven from, by the human plan. Every atom is where X-rays found it, in a crystal. In the mat they lie less neatly.':
    'Kolageno siūlų, iš kurių išaustas kilimėlis, galai pagal žmogaus planą. Kiekvienas atomas yra ten, kur jį rado rentgeno spinduliai kristale. Kilimėlyje jie guli ne taip tvarkingai.',
  'The enzyme that starts to turn alcohol into vinegar. It sits on the inner skin of a relative of these bacteria. Every atom is where an electron microscope found it. Hydrogen and all that is around it are left out.':
    'Fermentas, nuo kurio alkoholis pradeda virsti actu. Jis įsitvirtinęs šių bakterijų giminaitės vidinėje membranoje. Kiekvienas atomas yra ten, kur jį rado elektroninis mikroskopas. Vandenilis ir viskas aplink praleista.',
};

/** What the steps on the way in are called, and what is written there. */
const STEPS: Record<string, string> = {
  'The homestead and everything in it are made up. Keep zooming in: what is inside was measured, all the way to the atoms.': 'Sodyba ir viskas joje išgalvota. Artinkite toliau: tai, kas viduje, išmatuota iki pat atomų.',
  'Smaller than a wave of light, so nothing here has a colour. How it broke is drawn in: broken surfaces look much the same at every size. Keep zooming in.':
    'Mažiau už šviesos bangą, todėl niekas čia neturi spalvos. Kaip tai lūžo, nupiešta: lūžio paviršiai įvairiu masteliu atrodo panašiai. Artinkite toliau.',
  'The shape of this grain and of the opening in it are made up. Salt splits along flat steps, because its atoms lie in straight rows, the way they were measured.':
    'Šio grūdelio ir angos jame forma išgalvota. Druska skyla lygiais laipteliais, nes jos atomai išsidėstę tiesiomis eilėmis – taip, kaip išmatuota.',
  'The shape of this grain and of the opening in it are made up. Quartz breaks in shells, like glass. Its atoms lie the way they were measured.':
    'Šio grūdelio ir angos jame forma išgalvota. Kvarcas lūžta kriauklės formos paviršiais, kaip stiklas. Jo atomai išsidėstę taip, kaip išmatuota.',
  'The shapes of these crystals and of the opening are made up. Iron stretches before it tears, and that leaves small bowls behind. Its atoms lie the way they were measured.':
    'Šių kristalų ir angos formos išgalvotos. Geležis prieš plyšdama išsitempia, todėl lieka maži dubenėliai. Jos atomai išsidėstę taip, kaip išmatuota.',

  // Why nothing moves in some views.
  'There is no wind here, so nothing moves from this far away.':
    'Čia nėra vėjo, todėl iš taip toli niekas nejuda.',
  'Nothing moves from this far away. Closer by it does what it did while it was alive.':
    'Iš taip toli niekas nejuda. Iš arčiau matosi, kas vyko, kol buvo gyva.',
  'Nothing moves from this far away. Closer by you see how the rot spreads.':
    'Iš taip toli niekas nejuda. Iš arčiau matosi, kaip plinta puvinys.',
  'Nothing moves here, because it is solid. Only its atoms tremble, far too little to see from here.':
    'Čia niekas nejuda, nes tai kieta medžiaga. Tik jos atomai virpa, bet per mažai, kad iš čia matytųsi.',
  'From here nothing seems to move. What does is too small to see.':
    'Iš čia atrodo, kad niekas nejuda. Kas juda, per maža, kad matytųsi.',
  'Nothing moves here, because this wood is dead and dry. Only its atoms tremble, far too little to see from here.':
    'Čia niekas nejuda, nes ši mediena negyva ir sausa. Tik jos atomai virpa, bet per mažai, kad iš čia matytųsi.',
  'Nothing moves here, because this wood is dead and dry. While the tree lived, water rose through these tubes, straight towards you.':
    'Čia niekas nejuda, nes ši mediena negyva ir sausa. Kol medis buvo gyvas, šiais vamzdeliais kilo vanduo, tiesiai į jus.',
  'Nothing moves here, because what lies on such a slide is no longer alive.':
    'Čia niekas nejuda, nes tai, kas guli ant tokio stiklelio, nebegyva.',
  'Nothing moves here, because it is no longer alive. While it was, the hair grew out of the skin along the way you look, and far too slowly to see.':
    'Čia niekas nejuda, nes tai nebegyva. Kol buvo gyva, plaukas augo iš odos išilgai jūsų žvilgsnio ir per lėtai, kad tai matytųsi.',
  'Nothing moves here. The cells of a hair die while it grows, and are packed too tightly for anything to get about.':
    'Čia niekas nejuda. Plauko ląstelės žūva jam augant ir būna prikimštos taip tankiai, kad niekas negali judėti.',
  'The cells keep still. Air and water vapour pass between them, and neither can be seen.':
    'Ląstelės nejuda. Tarp jų juda oras ir vandens garai, bet nei vieno, nei kito nesimato.',
  'Nothing moves here, because each thread is held fast by those around it. Only its atoms tremble, far too little to see from here.':
    'Čia niekas nejuda, nes kiekvieną siūlą tvirtai laiko gretimi. Tik jo atomai virpa, bet per mažai, kad iš čia matytųsi.',
  'The walls of these cells keep still. What moves is inside them, too small to see from here.':
    'Šių ląstelių sienelės nejuda. Kas juda, yra jų viduje ir per maža, kad iš čia matytųsi.',
  'The silicon is solid and keeps still. Electrons that light has set free rush through it, but hardly one is ever in view here.':
    'Silicis kietas ir nejuda. Pro jį lekia šviesos išlaisvinti elektronai, bet čia beveik niekada nė vieno nesimato.',
  'A kidney does not move by itself. Blood rushes through it while it is alive, but the cells in it are too small to see from here.':
    'Pats inkstas nejuda. Kol jis gyvas, pro jį teka daug kraujo, bet kraujo ląstelės per mažos, kad iš čia matytųsi.',
  'Nothing moves here, because these cells are dead.':
    'Čia niekas nejuda, nes šios ląstelės negyvos.',
  'Nothing seems to move here. An apple lives on after it is picked, but its cells only use up their sugar, and that cannot be seen.':
    'Atrodo, kad čia niekas nejuda. Nuskintas obuolys toliau gyvena, bet jo ląstelės tik naudoja savo cukrų, o to nesimato.',
  'Nothing moves here, because the cell is dry and empty.':
    'Čia niekas nejuda, nes ląstelė sausa ir tuščia.',
  'On the table': 'Ant stalo',
  'A grain of salt': 'Druskos grūdelis',
  'Inside the salt': 'Druskos viduje',
  'In the sandpit': 'Smėlio dėžėje',
  'A grain of sand': 'Smėlio grūdelis',
  'Inside the sand': 'Smėlio viduje',
  'At the gate': 'Prie vartų',
  'Crystals of iron': 'Geležies kristalai',
  'Inside the iron': 'Geležies viduje',
  'The paint is scratched here. Bare iron shows, made of many small crystals.': 'Čia dažai nubraukti. Matyti plika geležis, sudaryta iš daugybės mažų kristalų.',
  'On the boulder': 'Ant riedulio',
  'A crystal of feldspar': 'Lauko špato kristalas',
  'Inside the feldspar': 'Lauko špato viduje',
  'Granite: pink and white feldspar, grey quartz and black mica. Their usual sizes and shares are known, but these grains are drawn in.':
    'Granitas: rausvas ir baltas lauko špatas, pilkas kvarcas ir juodas žėrutis. Įprasti jų dydžiai ir kiekiai žinomi, bet šie grūdeliai nupiešti.',
  'An opening in a crystal of pink feldspar, which splits along flat steps. The opening is made up. The atoms in it lie the way they were measured.':
    'Anga rausvo lauko špato kristale, kuris skyla lygiais laipteliais. Anga išgalvota. Atomai joje išsidėstę taip, kaip išmatuota.',
  'On the cold frame': 'Ant šiltlysvės',
  'A chip in the glass': 'Stiklo įskilimas',
  'Inside the glass': 'Stiklo viduje',
  'A lid of glass on a box of seedlings, with a small chip in it. All of it is made up.': 'Stiklinis daigų dėžės dangtis su nedideliu įskilimu. Visa tai išgalvota.',
  'An opening in the glass. Glass has no flat planes to split along, so it breaks in shells with fine ripples. They are drawn in.':
    'Anga stikle. Stiklas neturi lygių plokštumų, išilgai kurių skiltų, todėl lūžta kriauklės formos paviršiais su smulkiomis raibulėmis. Jos nupieštos.',
  'On the path': 'Ant tako',
  'Inside the cement': 'Cemento viduje',
  'Inside calcium hydroxide': 'Kalcio hidroksido viduje',
  'Pebbles and sand, held together by cement. All of them are drawn in, in the usual sizes.': 'Akmenukai ir smėlis, kuriuos laiko cementas. Visi jie nupiešti, įprastų dydžių.',
  'A real X-ray scan of another piece of hardened cement. White has not met water yet, light grey is calcium hydroxide, darker grey is the glue of cement, and black is air.':
    'Tikras kito sukietėjusio cemento gabalėlio rentgeno skenavimas. Balta dar nesusitiko su vandeniu, šviesiai pilka – kalcio hidroksidas, tamsiau pilka – cemento klijai, o juoda – oras.',
  'A crystal of calcium hydroxide': 'Kalcio hidroksido kristalas',
  'This light grey crystal is where the scan has one. The scan is too coarse from here on, so how it splits is drawn in: into flat layers, as such crystals do.':
    'Šis šviesiai pilkas kristalas yra ten, kur jis yra ir skenavime. Toliau skenavimas per grubus, todėl nupiešta, kaip tokie kristalai skyla – lygiais sluoksniais.',
  'On the leaf': 'Ant lapo',
  'Inside the leaf': 'Lapo viduje',
  'Between the atoms of a leaf': 'Tarp lapo atomų',
  'The top of a maple leaf. Its veins, the cells of its skin and the pores between them are drawn in.': 'Klevo lapo viršus. Gyslos, odelės ląstelės ir žiotelės tarp jų nupieštos.',
  'A real X-ray scan of another maple leaf. Green are its cells, dark is the air between them, and pale are the veins. The colours are added.':
    'Tikras kito klevo lapo rentgeno skenavimas. Žalios yra ląstelės, tamsus – oras tarp jų, o blyškios – gyslos. Spalvos pridėtos.',
  'Among the cells of a leaf': 'Tarp lapo ląstelių',
  'A real scan with an electron microscope, of a relative of tobacco. The dark green bodies are chloroplasts, where a leaf turns light into sugar. The colours are added.':
    'Tikras tabako giminaičio skenavimas elektroniniu mikroskopu. Tamsiai žali kūneliai – chloroplastai, kuriuose lapas šviesą paverčia cukrumi. Spalvos pridėtos.',
  'Inside a chloroplast': 'Chloroplasto viduje',
  'A real scan of a chloroplast of tobacco. The dark stacks are membranes full of chlorophyll, and the large smooth body is starch. The colours are added.':
    'Tikras tabako chloroplasto skenavimas. Tamsios rietuvės – membranos, pilnos chlorofilo, o didelis lygus kūnas – krakmolas. Spalvos pridėtos.',
  'In a stack of membranes': 'Membranų rietuvėje',
  'A stack of thin membranes, seen from the side. Each large green body is one photosystem II in its measured shape, a machine that splits water with light. A computer set them in rows, about as crowded as they are in a leaf. The smaller bodies are made up, and the colours are added.':
    'Plonų membranų rietuvė iš šono. Kiekvienas didelis žalias kūnelis – išmatuotos formos II fotosistema, šviesa vandenį skaidantis įrenginys. Kompiuteris jas sustatė eilėmis, maždaug taip tankiai, kaip lape. Mažesni kūneliai išgalvoti, o spalvos pridėtos.',
  'On the skin of a leaf': 'Ant lapo odelės',
  'Cells that fit like pieces of a puzzle, and between them the pores through which a leaf breathes. All of it is drawn in. Most trees have their pores only on the underside of a leaf. Here they are on top, so that you can see them.':
    'Ląstelės, sukibusios kaip dėlionės dalys, o tarp jų – žiotelės, pro kurias lapas kvėpuoja. Visa tai nupiešta. Daugumos medžių žiotelės yra tik apatinėje lapo pusėje. Čia jos viršuje, kad jas matytumėte.',
  'On the skin of a blade of grass': 'Ant žolės lapo odelės',
  'Long cells in rows, and between them the pores through which grass breathes. All of it is drawn in.':
    'Ilgos ląstelės eilėmis, o tarp jų – žiotelės, pro kurias žolė kvėpuoja. Visa tai nupiešta.',
  'Photosystem II': 'II fotosistema',
  'On a blade of grass': 'Ant žolės lapo',
  'Inside the grass': 'Žolės viduje',
  'Inside cellulose': 'Celiuliozės viduje',
  'A blade of grass that bends over. Its cells lie in rows, and are drawn in.': 'Palinkęs žolės lapas. Jo ląstelės išsidėsčiusios eilėmis ir yra nupieštos.',
  'A real X-ray scan of reed grass. The pale outside is its skin, green are the cells inside, and dark is the air between them. The colours are added.':
    'Tikras nendrinės žolės rentgeno skenavimas. Blyškus kraštas – odelė, žalios – vidaus ląstelės, tamsus – oras tarp jų. Spalvos pridėtos.',
  'Among the cells': 'Tarp ląstelių',
  'A real scan with an electron microscope, of a relative of tobacco, because none of grass was found. The way in leads to the wall between a cell and the air. The colours are added.':
    'Tikras tabako giminaičio skenavimas elektroniniu mikroskopu, nes žolės rasti nepavyko. Kelias gilyn veda prie sienelės tarp ląstelės ir oro. Spalvos pridėtos.',
  'The wall of a cell': 'Ląstelės sienelė',
  'A real scan of the wall of a cell of tobacco. Such walls keep a blade of grass upright. They are woven out of threads of cellulose, too thin to see here.':
    'Tikras tabako ląstelės sienelės skenavimas. Tokios sienelės laiko žolės lapą stačią. Jos išaustos iš celiuliozės siūlų, kurie per ploni, kad čia matytųsi.',
  'Inside the wall of a cell': 'Ląstelės sienelės viduje',
  'Threads of cellulose are only about 3 nm thick, and lie side by side in bundles. How they lie is drawn in. Further in it is one large crystal.':
    'Celiuliozės siūlai tik apie 3 nm storio ir guli greta, susitelkę į pluoštelius. Kaip jie guli, nupiešta. Giliau tai vienas didelis kristalas.',
  'On the flower': 'Ant gėlės',
  'Among the cells of a petal': 'Tarp žiedlapio ląstelių',
  'In the sap of a petal': 'Žiedlapio sultyse',
  'A flower with five petals. All of it is drawn in.': 'Gėlė su penkiais žiedlapiais. Ji visa nupiešta.',
  'A real scan with a light microscope, of a petal of Gilia stellata. Each cell stands up like a cone. One of them is cut open. The violet is added.':
    'Tikras augalo „Gilia stellata“ žiedlapio skenavimas šviesiniu mikroskopu. Kiekviena ląstelė stūkso kaip kūgis. Viena jų perpjauta. Violetinė spalva pridėta.',
  'Inside a cell of a petal': 'Žiedlapio ląstelės viduje',
  'Most of a cell is a bubble of clear sap, with the pigment in it. In many petals some of it gathers in tiny droplets. The scan shows no more from here on, so they are drawn in, smaller than most.':
    'Didžiąją ląstelės dalį užima skaidrių sulčių pūslelė, kurioje yra pigmentas. Daugelyje žiedlapių dalis jo susitelkia į mažyčius lašelius. Toliau skenavimas nieko nerodo, todėl jie nupiešti, mažesni nei dauguma tikrų.',
  'On the glass slide': 'Ant objektinio stiklelio',
  'Around the root of a hair': 'Aplink plauko šaknį',
  'A thin slice of the skin of a mouse on a slide of glass, as they are made for microscopes. The small rings are roots of hairs, cut across. One of them was scanned, and the others are copies of it. The rest is drawn.':
    'Plonas pelės odos pjūvis ant objektinio stiklelio, kokie ruošiami mikroskopams. Maži žiedai – skersai perpjautos plaukų šaknys. Viena jų nuskenuota, kitos – jos kopijos. Visa kita nupiešta.',
  'A real scan with an electron microscope, of a hair of a mouse in its root. The golden middle is the hair, 0.015 mm thick. A dark sheath holds on to it, and around that is living skin. The colours are added.':
    'Tikras pelės plauko šaknyje skenavimas elektroniniu mikroskopu. Auksinis vidurys – 0,015 mm storio plaukas. Jį laiko tamsi makštis, o aplink ją – gyva oda. Spalvos pridėtos.',
  'Inside a hair': 'Plauko viduje',
  'The same scan. A hair is made of long cells that have died. They are packed with keratin, and hardly anything else can be told apart in them. The colours are added.':
    'Tas pats skenavimas. Plauką sudaro ilgos negyvos ląstelės. Jos prigrūstos keratino, ir beveik nieko kito jose neįžiūrėsi. Spalvos pridėtos.',
  'Among threads of keratin': 'Tarp keratino siūlų',
  'Threads of keratin, about 7 nm thick, cut across. They are too thin for the scan, so they are drawn, in the usual sizes.':
    'Skersai perpjauti keratino siūlai, apie 7 nm storio. Skenavimui jie per ploni, todėl nupiešti, įprastų dydžių.',
  'Inside keratin': 'Keratino viduje',
  'On the plaster': 'Ant pleistro',
  'Among red blood cells': 'Tarp raudonųjų kraujo ląstelių',
  'Inside haemoglobin': 'Hemoglobino viduje',
  'A plaster with a fresh drop of blood on it. All of it is drawn in, in the usual sizes.': 'Pleistras su šviežiu kraujo lašu. Viskas nupiešta, įprastų dydžių.',
  'Each red cell has the shape and size that were measured in human blood. Some stick together in stacks, as they like to do. The small pale ones are platelets, which close wounds. How they lie is made up, and so that you can see through, there are fewer than in truth. The colours are added.':
    'Kiekvienos raudonosios ląstelės forma ir dydis tokie, kokie išmatuoti žmogaus kraujyje. Kai kurios sulimpa į stulpelius – taip joms būdinga. Mažos blyškios – trombocitai, užkemšantys žaizdas. Kaip jos išsidėsčiusios, išgalvota, o kad matytumėte kiaurai, jų mažiau nei iš tikrųjų. Spalvos pridėtos.',
  'Inside a red blood cell': 'Raudonosios kraujo ląstelės viduje',
  'A real scan with an electron microscope, of a red cell of a mouse. It has no nucleus. Nearly all that is in it is haemoglobin, so it looks the same everywhere. The colours are added.':
    'Tikras pelės raudonosios ląstelės skenavimas elektroniniu mikroskopu. Branduolio ji neturi. Beveik viskas joje yra hemoglobinas, todėl ji visur atrodo vienodai. Spalvos pridėtos.',
  'In a crowd of haemoglobin': 'Hemoglobino spūstyje',
  'Each red body is one molecule of human haemoglobin, in its measured shape. A computer packed them together, as many as there are in a red cell. The colours are added.':
    'Kiekvienas raudonas kūnelis – viena žmogaus hemoglobino molekulė, išmatuotos formos. Kompiuteris jas sudėjo taip tankiai, kaip raudonojoje ląstelėje. Spalvos pridėtos.',
  'A white cell among red ones': 'Baltoji ląstelė tarp raudonųjų',
  'Inside DNA': 'DNR viduje',
  'The pale cell with all the folds is a white one, drawn in the usual size. The red ones have the shape that was measured in human blood. There are about 700 of them for each white one. How they lie is made up, and the colours are added.':
    'Blyškioji raukšlėta ląstelė – baltoji, nupiešta įprasto dydžio. Raudonųjų forma tokia, kokia išmatuota žmogaus kraujyje. Vienai baltajai jų tenka apie 700. Kaip jos išsidėsčiusios, išgalvota, o spalvos pridėtos.',
  'A white blood cell': 'Baltoji kraujo ląstelė',
  'A real scan with an electron microscope, of a human T cell that was grown in a laboratory. T cells find other cells that are ill. The large round body is its nucleus. The colours are added.':
    'Tikras laboratorijoje išaugintos žmogaus T ląstelės skenavimas elektroniniu mikroskopu. T ląstelės randa kitas, sergančias ląsteles. Didelis apvalus kūnas – jos branduolys. Spalvos pridėtos.',
  'Inside its nucleus': 'Jos branduolio viduje',
  'The same scan. Where it is dark, DNA is packed away tightly. Where it is pale, it lies open, and can be read. The colours are added.':
    'Tas pats skenavimas. Kur tamsu, DNR sandariai supakuota. Kur šviesu, ji atvira ir gali būti skaitoma. Spalvos pridėtos.',
  'In a tangle of DNA': 'DNR raizginyje',
  'Beads of protein, each with DNA wound around it almost twice, and more DNA from one to the next. The shapes were measured. A computer laid out the string, as crowded as it is in a nucleus. The colours are added.':
    'Baltymo karoliukai, kiekvienas beveik dukart apvyniotas DNR, o nuo vieno prie kito eina dar DNR. Formos išmatuotos. Kompiuteris vėrinį išdėstė taip tankiai, kaip branduolyje. Spalvos pridėtos.',
  'In the rain barrel': 'Lietaus statinėje',
  'Among algae in rain water': 'Tarp dumblių lietaus vandenyje',
  'Inside water': 'Vandens viduje',
  'A barrel full of rain, and a drop of it on a leaf that floats there. All of it is drawn in.': 'Pilna lietaus statinė ir jo lašas ant plūduriuojančio lapo. Viskas nupiešta.',
  'Life in old rain water. The green cells with two tails are algae, and the golden boats are diatoms, algae in a box of glass. The large one covered with hairs is a ciliate, which eats the others. The smallest are bacteria. They are drawn in the usual sizes, and closer together than in truth. Only the alga in the middle is a real scan.':
    'Gyvybė pastovėjusiame lietaus vandenyje. Žalios ląstelės su dviem uodegėlėmis – dumbliai, auksinės valtelės – titnagdumbliai, gyvenantys stikliniame kiautelyje. Didžioji, apaugusi plaukeliais, – infuzorija, kuri minta kitais. Mažiausios – bakterijos. Jos nupieštos įprasto dydžio, tik arčiau viena kitos nei iš tikrųjų. Tikras skenavimas – tik dumblis viduryje.',
  'Beside an alga': 'Šalia dumblio',
  'A real scan of an alga that was frozen in water in an instant. The folded layers on the left catch light, as in a leaf. The colours are added, and what floats around it is drawn in.':
    'Tikras akimirksniu vandenyje užšaldyto dumblio skenavimas. Kairėje esantys sulankstyti sluoksniai gaudo šviesą, kaip ir lape. Spalvos pridėtos, o tai, kas plūduriuoja aplink, nupiešta.',
  'In the water': 'Vandenyje',
  'Hardly anything but water is left here: tiny grains of clay, and viruses that prey on bacteria, with a head, a tail and six thin legs. They are drawn in the usual sizes, and far closer together than in truth.':
    'Čia, be vandens, beveik nieko neliko: tik mažytės molio dalelės ir bakterijas puolantys virusai su galva, uodega ir šešiomis plonomis kojelėmis. Jie nupiešti įprasto dydžio, tik daug arčiau vienas kito nei iš tikrųjų.',
  'On the fence post': 'Ant tvoros stulpo',
  'Among the cells of wood': 'Tarp medienos ląstelių',
  'The sawn top of a fence post of pine. Each ring is a year. The post and its rings are drawn in.': 'Nupjautas pušinio tvoros stulpo viršus. Kiekviena rievė – vieneri metai. Stulpas ir jo rievės nupiešti.',
  'A real X-ray scan of pine wood, cut across. Each hollow was a cell, a tube that carried water up the tree. Wide ones grew in spring, and narrow ones with thick walls in late summer. The colours are added.':
    'Tikras skersai perpjautos pušies medienos rentgeno skenavimas. Kiekviena tuštuma buvo ląstelė – vamzdelis, kuriuo vanduo kilo į medį. Plačios užaugo pavasarį, o siauros storomis sienelėmis – vasaros pabaigoje. Spalvos pridėtos.',
  'The wall of a wood cell': 'Medienos ląstelės sienelė',
  'One cell of a poplar, because no such picture of pine was found. A fine needle felt its way across it. The thick pale layer is nearly pure cellulose. The colours are added.':
    'Viena tuopos ląstelė, nes tokio pušies vaizdo nerasta. Ją apčiupinėjo plona adata. Storas blyškus sluoksnis – beveik gryna celiuliozė. Spalvos pridėtos.',
  'Inside the wall of a wood cell': 'Medienos ląstelės sienelės viduje',
  'The same wall of poplar from closer by, felt out with the same needle. The hollow of the cell is on the right. The colours are added.': 'Ta pati tuopos sienelė iš arčiau, apčiupinėta ta pačia adata. Ląstelės tuštuma yra dešinėje. Spalvos pridėtos.',
  'Between threads of cellulose': 'Tarp celiuliozės siūlų',
  'The threads are too thin for this needle. They are drawn in, side by side in bundles, as they lie in such a wall. Keep zooming in.':
    'Šiai adatai siūlai per ploni. Jie nupiešti greta, pluošteliais, kaip ir guli tokioje sienelėje. Artinkite toliau.',
  'In the compost': 'Komposte',
  'Inside a crumb of soil': 'Dirvožemio trupinėlio viduje',
  'Inside a ribosome': 'Ribosomos viduje',
  'A box of compost: crumbs of soil, dead leaves, twigs and peel. All of it is drawn in.': 'Komposto dėžė: dirvožemio trupinėliai, sudžiūvę lapai, šakelės ir žievelės. Viskas nupiešta.',
  'A real X-ray scan of a crumb of soil from a forest. The smooth bodies are grains of rock, and the dark gaps let air and water in. The one in the middle was left by a root. The colours are added.':
    'Tikras miško dirvožemio trupinėlio rentgeno skenavimas. Lygūs kūnai – uolienos grūdeliai, o pro tamsius tarpus patenka oras ir vanduo. Tarpą viduryje paliko šaknis. Spalvos pridėtos.',
  'On a piece of a plant': 'Ant augalo gabalėlio',
  'A real X-ray scan of a splinter of charred walnut shell, with bacteria on it. They are the brightest spots in the middle, only just large enough to be seen like this. The bacteria that swim around in front of it are drawn in, in the usual size. The colours are added.':
    'Tikras apanglėjusio graikinio riešuto kevalo skeveldros su bakterijomis rentgeno skenavimas. Bakterijos – ryškiausios dėmelės viduryje, vos vos pakankamai didelės, kad taip matytųsi. Priešais plaukiojančios bakterijos nupieštos įprasto dydžio. Spalvos pridėtos.',
  'Inside a bacterium': 'Bakterijos viduje',
  'A real scan with an electron microscope, of Bacillus subtilis, which lives in soil and compost. The dark lines are its wall and its skin. The many dark dots inside are ribosomes. The colours are added.':
    'Tikras bakterijos „Bacillus subtilis“, gyvenančios dirvožemyje ir komposte, skenavimas elektroniniu mikroskopu. Tamsios linijos – jos sienelė ir membrana. Daugybė tamsių taškelių viduje – ribosomos. Spalvos pridėtos.',
  'Between ribosomes': 'Tarp ribosomų',
  'Each large body is a ribosome in its measured shape, a machine that builds proteins. The small ones stand for all the other proteins, and are made up. A computer packed them together, as crowded as it is in a bacterium. The colours are added.':
    'Kiekvienas didelis kūnelis – išmatuotos formos ribosoma, baltymus gaminantis įrenginys. Mažieji vaizduoja visus kitus baltymus ir yra išgalvoti. Kompiuteris juos sudėjo taip tankiai, kaip bakterijoje. Spalvos pridėtos.',
  'On the solar panel': 'Ant saulės baterijos',
  'On a solar cell': 'Ant saulės elemento',
  'Inside the silicon': 'Silicio viduje',
  'Cells of silicon behind glass. The thin lines are silver, and lead the current away. All of it is drawn, in the sizes of a common panel.': 'Silicio elementai po stiklu. Plonos linijos – sidabras, kuriuo nuteka srovė. Viskas nupiešta, įprastos baterijos dydžių.',
  'The bare surface of a cell, without the glass and plastic above it. It is etched into tiny pyramids, so that less light gets away. They are drawn, with the angle that such pyramids have, because no picture was found that may be used.':
    'Plikas elemento paviršius, be ant jo esančio stiklo ir plastiko. Jame išėsdintos mažytės piramidės, kad pabėgtų mažiau šviesos. Jos nupieštos tokio kampo, kokį tokios piramidės turi, nes nerasta vaizdo, kurį būtų galima naudoti.',
  'Inside the silicon of the cell': 'Elemento silicio viduje',
  'An opening in the cell, which is a slice of one single crystal, and splits along flat faces. The opening is made up. The atoms in it lie the way they were measured.':
    'Anga elemente, kuris yra vieno vienintelio kristalo riekelė ir skyla lygiomis plokštumomis. Anga išgalvota. Atomai joje išsidėstę taip, kaip išmatuota.',

  'The ball was only a convention. This is the cloud of the electrons, worked out with quantum mechanics for this kind of atom. Those that hold it to other atoms point at the neighbours that are there, in a simplified way. The nucleus is in the middle, drawn far larger than it is. The colours are made up.':
    'Rutulys buvo tik susitarimas. Tai elektronų debesis, šiai atomų rūšiai apskaičiuotas pagal kvantinę mechaniką. Tie elektronai, kurie jungia atomą su kitais, supaprastintai nukreipti į tikruosius kaimynus. Branduolys yra viduryje, nupieštas daug didesnis, nei yra. Spalvos išgalvotos.',
  'The nucleus holds nearly all the weight, in protons (red) and neutrons (blue). How many there are was measured, and also that they get thinner towards the outside, without an edge. Their colours and how they lie are made up.':
    'Beveik visas svoris yra branduolyje: protonuose (raudoni) ir neutronuose (mėlyni). Išmatuota, kiek jų yra ir kad į išorę jie retėja, be aiškaus krašto. Spalvos ir išsidėstymas išgalvoti.',
  'A proton is about as wide as this was measured to be. Two up quarks and a down quark are in it, held by gluons. They glow here as a string in the shape of a Y, which is what computers find. Nobody can see any of it: the rest is a picture of an idea.':
    'Protonas maždaug tokio pločio, koks išmatuotas. Jame yra du kylantieji ir vienas krintantysis kvarkas, kuriuos laiko gliuonai. Čia jie švyti kaip Y raidės formos styga – tokią formą randa kompiuteriai. Niekas viso to nemato: visa kita – tik idėjos paveikslas.',
  'A neutron is about as wide as a proton. Two down quarks and an up quark are in it, held by gluons. They glow here as a string in the shape of a Y, which is what computers find. Nobody can see any of it: the rest is a picture of an idea.':
    'Neutronas maždaug tokio pat pločio kaip protonas. Jame yra du krintantieji ir vienas kylantysis kvarkas, kuriuos laiko gliuonai. Čia jie švyti kaip Y raidės formos styga – tokią formą randa kompiuteriai. Niekas viso to nemato: visa kita – tik idėjos paveikslas.',
  'A quark. No experiment has found a size, or anything inside. If it has a size, it is smaller than the ball around it. Nobody has looked any closer, so this is where the zoom ends.':
    'Kvarkas. Joks bandymas nerado nei jo dydžio, nei ko nors viduje. Jei dydį jis turi, tai mažesnį už rutulį aplink jį. Arčiau niekas nėra pažvelgęs, todėl artinimas čia ir baigiasi.',
  'An electron. No experiment has found a size, or anything inside. If it has a size, it is smaller than the ball around it. Nobody has looked any closer, so this is where the zoom ends.':
    'Elektronas. Joks bandymas nerado nei jo dydžio, nei ko nors viduje. Jei dydį jis turi, tai mažesnį už rutulį aplink jį. Arčiau niekas nėra pažvelgęs, todėl artinimas čia ir baigiasi.',

  'On the cut through a brain': 'Smegenų pjūvyje',
  'Inside the brain': 'Smegenų viduje',
  'In a receptor': 'Receptoriuje',
  'The homestead and the bench are made up. The organs on it are not: each was scanned as a whole. Keep zooming in, all the way to the atoms.':
    'Sodyba ir darbastalis išgalvoti. O organai ant jo – ne: kiekvienas nuskenuotas visas. Artinkite toliau, iki pat atomų.',
  'A real scan of a whole human brain, made with the X-rays of a synchrotron. The darker rim is grey matter, where the nerve cells are, and the paler inside is their wiring. It was cut only on the computer, and the colours are added.':
    'Tikras visų žmogaus smegenų skenavimas sinchrotrono rentgeno spinduliais. Tamsesnis kraštas – pilkoji medžiaga, kurioje yra nervinės ląstelės, o blyškesnis vidus – jų laidai. Perpjauta tik kompiuteriu, o spalvos pridėtos.',
  'The same brain. This part of it was scanned once more, ten times as sharp. Two folds of the grey matter meet here, and the pale ring between them is a blood vessel. The colours are added.':
    'Tos pačios smegenys. Ši jų vieta nuskenuota dar kartą, dešimt kartų ryškiau. Čia susitinka dvi pilkosios medžiagos raukšlės, o blyškus žiedas tarp jų – kraujagyslė. Spalvos pridėtos.',
  'In the grey matter': 'Pilkojoje medžiagoje',
  'Still the same brain. Every small dot in the grey matter is about as large as one cell. The thin skin along its edge holds it together. The colours are added.':
    'Vis dar tos pačios smegenys. Kiekvienas taškelis pilkojoje medžiagoje maždaug vienos ląstelės dydžio. Plona plėvelė išilgai krašto viską laiko kartu. Spalvos pridėtos.',
  'Among nerve cells': 'Tarp nervinių ląstelių',
  'A real scan with an electron microscope, of the brain of another person. The large pale bodies are nerve cells, each with its round nucleus. All that is between them is their wiring. The colours are added.':
    'Tikras kito žmogaus smegenų skenavimas elektroniniu mikroskopu. Dideli blyškūs kūnai – nervinės ląstelės, kiekviena su apvaliu branduoliu. Viskas tarp jų – jų laidai. Spalvos pridėtos.',
  'In the wiring of the brain': 'Smegenų laiduose',
  'The same scan. Each closed outline is a branch of some nerve cell, cut across. Those with a thick dark wall are wrapped in fat, so that signals run faster along them. The colours are added.':
    'Tas pats skenavimas. Kiekvienas uždaras kontūras – skersai perpjauta kurios nors nervinės ląstelės atauga. Tos, kurių sienelė stora ir tamsi, apvyniotos riebalais, kad signalai jomis bėgtų greičiau. Spalvos pridėtos.',
  'Where nerve cells meet': 'Kur susitinka nervinės ląstelės',
  'The same scan. The dark seam in the middle is a synapse: here one cell passes signals on to the next. The small bubbles are full of messengers. The three golden ones are drawn in, and the colours are added.':
    'Tas pats skenavimas. Tamsi siūlė viduryje – sinapsė: čia viena ląstelė perduoda signalus kitai. Mažos pūslelės pilnos signalinių medžiagų. Trys auksinės nupieštos, o spalvos pridėtos.',
  'At a synapse': 'Prie sinapsės',
  'A real scan of the brain of a mouse, frozen so fast that no ice could form. Two membranes face each other across a narrow gap. The round bubbles below bring the messengers. The golden ones are drawn in, and the colours are added.':
    'Tikras pelės smegenų skenavimas. Jos užšaldytos taip greitai, kad nespėjo susidaryti ledas. Dvi membranos žvelgia viena į kitą per siaurą plyšį. Apvalios pūslelės apačioje atneša signalines medžiagas. Auksinės nupieštos, o spalvos pridėtos.',
  'A receptor for messengers': 'Signalinių medžiagų receptorius',
  'On the cut through a heart': 'Širdies pjūvyje',
  'Inside the wall of the heart': 'Širdies sienelėje',
  'In the motor of a muscle': 'Raumens variklyje',
  'A real scan of a whole human heart, made with the X-rays of a synchrotron. The red is muscle, which presses the blood through the body. The yellow around it is fat, and the smooth hollow is a way for the blood. It was cut only on the computer, and the colours are added.':
    'Tikras visos žmogaus širdies skenavimas sinchrotrono rentgeno spinduliais. Raudona – raumuo, varantis kraują po kūną. Geltona aplink jį – riebalai, o lygi ertmė – kelias kraujui. Perpjauta tik kompiuteriu, o spalvos pridėtos.',
  'The same heart. This part of its wall was scanned once more, almost nine times as sharp. Muscle runs through it in thin sheets, with dark gaps in between that let them slide past each other. The colours are added.':
    'Ta pati širdis. Ši jos sienelės vieta nuskenuota dar kartą, beveik devynis kartus ryškiau. Raumuo eina plonais sluoksniais, o tamsūs tarpai leidžia jiems slysti vienas pro kitą. Spalvos pridėtos.',
  'Among fibres of muscle': 'Tarp raumens skaidulų',
  'Still the same heart. Each fine thread is a chain of muscle cells, and they all run the same way. The colours are added.':
    'Vis dar ta pati širdis. Kiekvienas plonas siūlelis – raumens ląstelių grandinė, ir visos jos eina ta pačia kryptimi. Spalvos pridėtos.',
  'Among the cells of a heart': 'Tarp širdies ląstelių',
  'A real scan with an electron microscope, of the heart of a young mouse. The striped cells are the muscle. The pale holes are the finest blood vessels, and the round bodies are nuclei. The colours are added.':
    'Tikras jaunos pelės širdies skenavimas elektroniniu mikroskopu. Dryžuotos ląstelės – raumuo. Blyškios skylės – ploniausios kraujagyslės, o apvalūs kūnai – branduoliai. Spalvos pridėtos.',
  'Inside a cell that beats': 'Plakančios ląstelės viduje',
  'The same scan. The stripes are bundles of threads that pull on each other, and with each beat the stripes move closer together. The dark bodies beside them are mitochondria, which supply the energy, and the pale space is a fine blood vessel. The colours are added.':
    'Tas pats skenavimas. Dryžiai – vienas kitą traukiančių siūlų pluoštai, ir su kiekvienu dūžiu dryžiai suartėja. Tamsūs kūnai šalia – mitochondrijos, tiekiančios energiją, o blyškus tarpas – plona kraujagyslė. Spalvos pridėtos.',
  'Between the threads of a muscle': 'Tarp raumens siūlų',
  'The scan ends here. Its smallest dots are 0.008 thousandths of a millimetre wide, as wide as one of the thin threads. So the threads are drawn in, in the usual sizes and as far apart as usual: the thick red ones are myosin, and the thin pale ones are actin. What comes next was measured on its own.':
    'Čia skenavimas baigiasi. Mažiausi jo taškeliai yra 0,008 tūkstantosios milimetro pločio, kaip vienas iš plonųjų siūlų. Todėl siūlai nupiešti įprastų dydžių ir įprastais tarpais: stori raudoni yra miozinas, o ploni blyškūs – aktinas. Kas toliau, išmatuota atskirai.',
  'The motor of a muscle': 'Raumens variklis',
  'On the cut through a lung': 'Plaučio pjūvyje',
  'Inside the lung': 'Plaučio viduje',
  'In the wall of a tube': 'Vamzdelio sienelėje',
  'A real scan of a whole human lung, the left one, made with the X-rays of a synchrotron. The holes are airways and blood vessels, which branch until they are finer than a hair. It was cut only on the computer, and the colours are added.':
    'Tikras viso kairiojo žmogaus plaučio skenavimas sinchrotrono rentgeno spinduliais. Skylės – kvėpavimo takai ir kraujagyslės, kurie šakojasi, kol tampa plonesni už plauką. Perpjauta tik kompiuteriu, o spalvos pridėtos.',
  'The same lung. This part of it was scanned once more, ten times as sharp. The fine net is made of air sacs, and the thick walls belong to airways and vessels. The colours are added.':
    'Tas pats plautis. Ši jo vieta nuskenuota dar kartą, dešimt kartų ryškiau. Smulkus tinklas – oro pūslelės, o storos sienelės priklauso kvėpavimo takams ir kraujagyslėms. Spalvos pridėtos.',
  'Between the air sacs': 'Tarp oro pūslelių',
  'Still the same lung. In the walls of the air sacs, thinner than a hair, the blood takes up oxygen and gives off carbon dioxide. The colours are added.':
    'Vis dar tas pats plautis. Oro pūslelių sienelėse, plonesnėse už plauką, kraujas pasiima deguonį ir atiduoda anglies dioksidą. Spalvos pridėtos.',
  'At the lining of an airway': 'Prie kvėpavimo takų gleivinės',
  'A real scan with an electron microscope, of the lining of an airway of another person. Along its edge stands a fringe of tiny hairs, called cilia. They sweep out dust and germs. The colours are added.':
    'Tikras kito žmogaus kvėpavimo takų gleivinės skenavimas elektroniniu mikroskopu. Palei jos kraštą stovi mažyčiai plaukeliai – blakstienėlės. Jos iššluoja dulkes ir mikrobus. Spalvos pridėtos.',
  'Among cilia': 'Tarp blakstienėlių',
  'The same scan. Each cilium is about 0.0003 mm thick, and beats some ten times a second while its cell is alive. The dark spots in the cell below are mitochondria, which supply the energy. The colours are added.':
    'Tas pats skenavimas. Kiekviena blakstienėlė maždaug 0,0003 mm storio ir, kol jos ląstelė gyva, suplaka kokius dešimt kartų per sekundę. Tamsios dėmės ląstelėje po jomis – mitochondrijos, tiekiančios energiją. Spalvos pridėtos.',
  'Inside a cilium': 'Blakstienėlės viduje',
  'A real scan of the tail of a sperm cell of a mouse, frozen so fast that no ice could form. It is built like a cilium, with some thick fibres added. The long bands are tubes that slide along each other to bend it. The colours are added.':
    'Tikras pelės spermatozoido uodegėlės skenavimas. Ji užšaldyta taip greitai, kad nespėjo susidaryti ledas. Uodegėlė sudaryta kaip blakstienėlė, tik su keliomis storomis skaidulomis. Ilgos juostos – vamzdeliai, kurie slysta vienas pro kitą ir ją lenkia. Spalvos pridėtos.',
  'A tube in a cilium': 'Blakstienėlės vamzdelis',
  'On the cut through a kidney': 'Inksto pjūvyje',
  'Inside the kidney': 'Inksto viduje',
  'Between threads of collagen': 'Tarp kolageno siūlų',
  'A real scan of a whole human kidney, made with the X-rays of a synchrotron. The blood is filtered in its outer rim, and the hollows inside gather the urine. It was cut only on the computer, and the colours are added.':
    'Tikras viso žmogaus inksto skenavimas sinchrotrono rentgeno spinduliais. Kraujas filtruojamas išoriniame jo krašte, o vidinėse ertmėse kaupiasi šlapimas. Perpjauta tik kompiuteriu, o spalvos pridėtos.',
  'The same kidney. This part of it was scanned once more, four times as sharp. Fine tubes run through it side by side, and the large holes are blood vessels. The colours are added.':
    'Tas pats inkstas. Ši jo vieta nuskenuota dar kartą, keturis kartus ryškiau. Greta eina ploni kanalėliai, o didelės skylės – kraujagyslės. Spalvos pridėtos.',
  'Among filters and tubes': 'Tarp filtrų ir kanalėlių',
  'Still the same kidney, scanned for a third time and even sharper. The round bodies are filters, each a tangle of blood vessels finer than a hair. The red cells in the one in the middle are drawn in, and the colours are added.':
    'Vis dar tas pats inkstas, nuskenuotas trečią kartą ir dar ryškiau. Apvalūs kūnai – filtrai, kiekvienas jų – už plauką plonesnių kraujagyslių kamuolėlis. Raudonosios ląstelės viduriniame filtre nupieštos, o spalvos pridėtos.',
  'At a filter of a kidney': 'Prie inksto filtro',
  'A real scan with an electron microscope, of a whole filter of a mouse. It is about a third as wide as one of ours. Blood runs through the pale loops in it, and what they let through gathers around them. The round red cells that move are drawn in, and the colours are added.':
    'Tikras viso pelės inksto filtro skenavimas elektroniniu mikroskopu. Jis maždaug tris kartus siauresnis už mūsų. Blyškiomis kilpomis jame teka kraujas, o tai, ką jos praleidžia, susirenka aplink. Judančios apvalios raudonosios ląstelės nupieštos, o spalvos pridėtos.',
  'At the wall of a tiny vessel': 'Prie mažytės kraujagyslės sienelės',
  'A real scan of a filter of another mouse. The pale rooms are vessels and the space around them. Cells wrap around the vessels with rows of small feet, and only water and small molecules get past. The red cells are drawn in, and the colours are added.':
    'Tikras kitos pelės inksto filtro skenavimas. Blyškios ertmės – kraujagyslės ir tarpas aplink jas. Kraujagysles eilėmis mažų kojyčių apglėbia ląstelės, ir pro jas prasprūsta tik vanduo ir mažos molekulės. Raudonosios ląstelės nupieštos, o spalvos pridėtos.',
  'In the wall that filters': 'Filtruojančioje sienelėje',
  'The same scan. On the right is the inside of the vessel, and on the left are the feet of a cell. The even grey band between them is a mat of protein, which holds back whatever is large. What moves is drawn in, larger than it is, and the colours are added.':
    'Tas pats skenavimas. Dešinėje – kraujagyslės vidus, kairėje – ląstelės kojytės. Lygi pilka juosta tarp jų – baltymų kilimėlis, sulaikantis viską, kas didelis. Kas juda, nupiešta didesnis nei iš tikrųjų, o spalvos pridėtos.',
  'In the mat of a filter': 'Filtro kilimėlyje',

  'On the cut through a rotten apple': 'Supuvusio obuolio pjūvyje',
  'Inside the rotten apple': 'Supuvusio obuolio viduje',
  'Inside the enzyme that makes vinegar': 'Actą gaminančio fermento viduje',
  'In the bruise of an apple': 'Sumuštoje obuolio vietoje',
  'Between the cells of an apple': 'Tarp obuolio ląstelių',
  'In an empty cell': 'Tuščioje ląstelėje',
  'Among threads of mould': 'Tarp pelėsio siūlų',
  'Among bacteria that make vinegar': 'Tarp actą gaminančių bakterijų',
  'At the skin of a bacterium': 'Prie bakterijos paviršiaus',
  'The homestead and the compost are made up. The apple on it is not: it was scanned as a whole. Keep zooming in, all the way to the atoms.':
    'Sodyba ir kompostas išgalvoti. O obuolys ant jo – ne: jis nuskenuotas visas. Artinkite toliau, iki pat atomų.',
  'A real X-ray scan of a whole apple that went bad in a store. The rot is brown here. It seems to have come in where the flower once was, and has eaten caves into the flesh. Above them are a seed and the stem. It was cut only on the computer, and the colours follow photographs of the same apple.':
    'Tikras viso sandėlyje sugedusio obuolio skenavimas rentgeno spinduliais. Puvinys čia rudas. Atrodo, jis pateko ten, kur kadaise buvo žiedas, ir išgraužė minkštime ertmes. Virš jų – sėkla ir kotelis. Perpjauta tik kompiuteriu, o spalvos parinktos pagal to paties obuolio nuotraukas.',
  'A real picture of a bruise in another apple, taken through a microscope. A blow broke the cells in the dark band, and they died. Rot finds its way in most easily where an apple is hurt. The dead cells were dyed to show them, and here they are brown.':
    'Tikra kito obuolio sumuštos vietos nuotrauka pro mikroskopą. Nuo smūgio tamsios juostos ląstelės suiro ir žuvo. Puvinys lengviausiai patenka ten, kur obuolys pažeistas. Kad žuvusios ląstelės būtų matomos, jos nudažytos, o čia pavaizduotos rudai.',
  'A real picture of a thin slice of another, healthy apple, taken through a microscope. Each round room is a cell that was full of juice, two or three times as wide as a hair. The gaps between them hold air, and so apples float. The colours are added.':
    'Tikra kito, sveiko obuolio plono pjūvio nuotrauka pro mikroskopą. Kiekvienas apvalus kambarėlis – ląstelė, kuri buvo pilna sulčių ir dukart ar triskart platesnė už plauką. Tarpuose tarp jų yra oro, todėl obuoliai plūduriuoja. Spalvos pridėtos.',
  'A real scan with an electron microscope, of one cell in the flesh of another ripe apple. It was dried and broken open, so only its thin wall is left. The colours are added.':
    'Tikras vienos kito prinokusio obuolio minkštimo ląstelės skenavimas elektroniniu mikroskopu. Ji išdžiovinta ir perlaužta, todėl liko tik plona sienelė. Spalvos pridėtos.',
  'A real scan with an electron microscope, of a wound in an apple, a day after spores of blue mould got in. The long threads are the mould, and the ball is a spore. The foam seems to come from the mould too, and to help it into the apple. The colours are added.':
    'Tikras obuolio žaizdos skenavimas elektroniniu mikroskopu, praėjus parai, kai į ją pateko mėlynojo pelėsio sporų. Ilgi siūlai – pelėsis, o rutulys – spora. Putas, atrodo, irgi išskiria pelėsis, ir jos padeda jam skverbtis į obuolį. Spalvos pridėtos.',
  'A real scan with an electron microscope, of bacteria that live on rotting fruit and turn alcohol into vinegar. These grew in a laboratory and were frozen. The smooth ones are alive, and the two dark, crumbled ones on the left are dead. The threads between them are cellulose, which they spin. The colours are added.':
    'Tikras bakterijų, kurios gyvena ant pūvančių vaisių ir alkoholį verčia actu, skenavimas elektroniniu mikroskopu. Šios išaugintos laboratorijoje ir užšaldytos. Lygiosios gyvos, o dvi tamsios, suirusios kairėje – žuvusios. Siūlai tarp jų – celiuliozė, kurią jos verpia. Spalvos pridėtos.',
  'The same slice of ice, scanned twice as sharp. Two thin skins wrap the bacterium, one inside the other. On the outer one lies a ribbon of cellulose that it has just spun. The colours are added.':
    'Ta pati ledo plokštelė, nuskenuota dvigubai ryškiau. Bakteriją gaubia dvi plonos membranos, viena kitos viduje. Prie išorinės – ką tik suverpta celiuliozės juostelė. Spalvos pridėtos.',
};

/** Names, and what the cards say. */
const CARDS: Record<string, string> = {
  Salt: 'Druska',
  'a grain of salt': 'druskos grūdelis',
  Sand: 'Smėlis',
  'a grain of sand': 'smėlio grūdelis',
  Iron: 'Geležis',
  'the iron of the gate': 'vartų geležis',
  Rock: 'Uoliena',
  'the granite boulder': 'granito riedulys',
  Glass: 'Stiklas',
  'the glass of the cold frame': 'šiltlysvės stiklas',
  Concrete: 'Betonas',
  'the concrete of the path': 'tako betonas',
  Leaf: 'Lapas',
  'the leaf of the maple': 'klevo lapas',
  Grass: 'Žolė',
  'the blade of grass': 'žolės lapas',
  'Flower petal': 'Žiedlapis',
  'the petal of the flower': 'gėlės žiedlapis',
  Hair: 'Plaukas',
  'the hair on the glass slide': 'plaukas ant objektinio stiklelio',
  'A slice of the skin of a mouse on a glass slide, on the garden table. The glass and most of the slice are made up. In the middle is a real scan of a hair in its root. The threads inside the hair are drawn, in sizes that were measured by others, and its atoms are real again.':
    'Pelės odos pjūvis ant objektinio stiklelio, ant sodo stalo. Stiklelis ir didžioji pjūvio dalis išgalvoti. Viduryje – tikras plauko šaknyje skenavimas. Plauko viduje esantys siūlai nupiešti pagal kitų išmatuotus dydžius, o jo atomai vėl tikri.',
  'Red blood cell': 'Raudonoji kraujo ląstelė',
  'the red cells in the drop of blood': 'raudonosios ląstelės kraujo laše',
  'White blood cell': 'Baltoji kraujo ląstelė',
  'the white cell in the drop of blood': 'baltoji ląstelė kraujo laše',
  'Rain barrel': 'Lietaus statinė',
  'the drop of rain on the leaf': 'lietaus lašas ant lapo',
  Wood: 'Mediena',
  'the wood of the fence': 'tvoros mediena',
  Compost: 'Kompostas',
  'the crumb of soil in the compost': 'dirvožemio trupinėlis komposte',
  'Solar panel': 'Saulės baterija',
  'the solar panel': 'saulės baterija',

  'Zoom in for the atoms.': 'Priartinkite ir pamatysite atomus.',
  'Zoom in for the atoms, which lie the way they were measured in something else of the same kind.': 'Priartinkite ir pamatysite atomus, išsidėsčiusius taip, kaip išmatuota kitame tokios pat rūšies daikte.',
  'A salt shaker on a garden table, with some salt spilled beside it. The table, the shaker and the shape of the grain are made up.': 'Druskinė ant sodo stalo, šalia pabiro šiek tiek druskos. Stalas, druskinė ir grūdelio forma išgalvoti.',
  'A sandpit. The shapes of its grains are made up. Most sand is quartz: silicon and oxygen.': 'Smėlio dėžė. Grūdelių formos išgalvotos. Dauguma smėlio yra kvarcas: silicis ir deguonis.',
  'An iron gate, with a scratch in its paint. Iron is made of many small crystals side by side. The gate and the shapes of those crystals are made up.':
    'Geležiniai vartai su įbrėžimu dažuose. Geležis sudaryta iš daugybės greta esančių mažų kristalų. Vartai ir tų kristalų formos išgalvoti.',
  'A boulder of granite, a rock that cooled slowly deep underground, so its crystals had time to grow. The boulder and the places of the crystals are made up. Zooming in leads into pink feldspar, the most common of them.':
    'Granito riedulys. Ši uoliena lėtai vėso giliai po žeme, todėl jos kristalai spėjo užaugti. Riedulys ir kristalų vietos išgalvoti. Artindami pateksite į rausvą lauko špatą, dažniausią iš jų.',
  'A cold frame, a low box with a lid of glass to grow seedlings in. It is made up. Its glass is pure silica here. Window glass also has sodium and calcium in it, which make it melt more easily.':
    'Šiltlysvė – žema dėžė su stikliniu dangčiu daigams auginti. Ji išgalvota. Jos stiklas čia – grynas silicio dioksidas. Langų stikle dar yra natrio ir kalcio, dėl kurių jis lengviau lydosi.',
  'Slabs of concrete: pebbles and sand, held together by cement. The slabs and the pebbles are made up. The cement between them is a real scan of another piece, 0.04 mm wide, and zooming in leads into one of its crystals.':
    'Betono plokštės: akmenukai ir smėlis, kuriuos laiko cementas. Plokštės ir akmenukai išgalvoti. Cementas tarp jų – tikras kito 0,04 mm pločio gabalėlio skenavimas, o artindami pateksite į vieną iš jo kristalų.',
  'A young maple with one leaf held out in front. The tree is made up. Inside the leaf are real scans, each of another plant: first maple, then tobacco and its relative, and at the end a protein of a pea.':
    'Jaunas klevas su vienu į priekį ištiestu lapu. Medis išgalvotas. Lapo viduje – tikri skenavimai, kiekvienas vis kito augalo: iš pradžių klevo, paskui tabako ir jo giminaičio, o pabaigoje – žirnio baltymas.',
  'Tall grass in a flower bed, with one blade that bends over. The bed and the blade are made up. Inside are real scans: first of reed grass, and further in of tobacco and its relative.':
    'Aukšta žolė gėlyne su vienu palinkusiu lapu. Gėlynas ir lapas išgalvoti. Viduje – tikri skenavimai: iš pradžių nendrinės žolės, o giliau – tabako ir jo giminaičio.',
  'Violet flowers in a flower bed. They are made up. The cells of the petal are a real scan of another flower, and zooming in leads into the sap of one of them. The pigment is cyanidin, which colours many red and purple flowers.':
    'Violetinės gėlės gėlyne. Jos išgalvotos. Žiedlapio ląstelės – tikras kitos gėlės skenavimas, o artindami pateksite į vienos iš jų sultis. Pigmentas – cianidinas, nudažantis daugybę raudonų ir purpurinių gėlių.',
  'A drop of blood on a plaster, on the garden table. The plaster and the drop are made up. The red cells in it have the shape that was measured in human blood. Inside one of them is a real scan of a cell of a mouse, and in that human haemoglobin, the protein that carries oxygen and makes blood red.':
    'Kraujo lašas ant pleistro, ant sodo stalo. Pleistras ir lašas išgalvoti. Raudonųjų ląstelių jame forma tokia, kokia išmatuota žmogaus kraujyje. Vienos iš jų viduje – tikras pelės ląstelės skenavimas, o jame žmogaus hemoglobinas – baltymas, kuris neša deguonį ir nudažo kraują raudonai.',
  'The same drop of blood on the plaster, at one of its white cells. The plaster and the drop are made up. The cell is a real scan of a human T cell, and zooming in leads into its nucleus, to the DNA.':
    'Tas pats kraujo lašas ant pleistro, prie vienos iš jo baltųjų ląstelių. Pleistras ir lašas išgalvoti. Ląstelė – tikras žmogaus T ląstelės skenavimas, o artindami pateksite į jos branduolį, prie DNR.',
  'An oak barrel that is full of rain. It is made up, and so are the leaves that float on it. What swims in the drop on one of them is drawn after the real life in ponds, puddles and barrels like this one. In the middle is a real scan of an alga, Chlamydomonas. Zooming in leads into the water beside it.':
    'Ąžuolinė statinė, pilna lietaus. Ji išgalvota, kaip ir joje plūduriuojantys lapai. Tai, kas plaukioja laše ant vieno iš jų, nupiešta pagal tikrą kūdrų, balų ir tokių statinių gyvybę. Viduryje – tikras dumblio chlamidomonos skenavimas. Priartinus patenkama į vandenį šalia jo.',
  'A fence of pine, grey from rain and sun. It is made up. In the top of one post are real pictures of wood: first cells of pine, then the wall of a cell of poplar. Zooming in leads to the cellulose that makes wood strong.':
    'Pušinė tvora, papilkėjusi nuo lietaus ir saulės. Ji išgalvota. Vieno stulpo viršuje – tikri medienos vaizdai: iš pradžių pušies ląstelės, paskui tuopos ląstelės sienelė. Artindami pasieksite celiuliozę, dėl kurios mediena tvirta.',
  'A wooden box of compost, where bacteria and fungi turn what is left of plants into soil. It is made up. In one of its crumbs are real scans: of soil, of bacteria on a piece of a plant, and of a bacterium from inside. Zooming in leads to a protein while it is being built.':
    'Medinė komposto dėžė, kurioje bakterijos ir grybai augalų liekanas paverčia dirvožemiu. Ji išgalvota. Viename iš trupinėlių – tikri skenavimai: dirvožemio, bakterijų ant augalo gabalėlio ir bakterijos iš vidaus. Artindami pasieksite baltymą, kuris kaip tik gaminamas.',
  'A solar panel on a stand. The panel and the surface of its cells are drawn. Light that reaches the silicon knocks electrons loose, and they flow away as electric current. Zooming in leads into the crystal.':
    'Saulės baterija ant stovo. Baterija ir jos elementų paviršius nupiešti. Silicį pasiekusi šviesa išmuša elektronus, ir šie nuteka kaip elektros srovė. Artindami pateksite į kristalą.',

  'Atoms in this grain': 'Atomų šiame grūdelyje',
  'about 1,200,000,000,000,000,000': 'apie 1 200 000 000 000 000 000',
  'about 10,000,000,000,000,000,000': 'apie 10 000 000 000 000 000 000',
  'Crystals in the metal': 'Kristalai metale',
  'about 0.07 mm wide here': 'čia apie 0,07 mm pločio',
  'feldspar, quartz and mica': 'lauko špatas, kvarcas ir žėrutis',
  'Crystals in the rock': 'Kristalai uolienoje',
  'about 2.6 mm wide here': 'čia apie 2,6 mm pločio',
  'Atoms in the simulation': 'Atomai modelyje',
  '648, in a block that repeats': '648, pasikartojančiame bloke',
  '2.20 g/cm³, as measured': '2,20 g/cm³, kaip išmatuota',
  'pebbles, sand and cement': 'akmenukai, smėlis ir cementas',
  'Smallest thing in the scan': 'Smulkiausia, kas matyti skenavime',
  'about 0.04 thousandths of a millimetre': 'apie 0,04 tūkstantosios milimetro',
  'Chloroplasts in the scan': 'Chloroplastai skenavime',
  'about 0.006 mm long': 'apie 0,006 mm ilgio',
  'Atoms in photosystem II': 'Atomai II fotosistemoje',
  '98,986, without hydrogen': '98 986, be vandenilio',
  'Threads of cellulose': 'Celiuliozės siūlai',
  'about 3 nm thick in a real plant': 'tikrame augale apie 3 nm storio',
  'about 3 nm thick': 'apie 3 nm storio',
  '2,201, in a block that repeats': '2 201, pasikartojančiame bloke',
  'Threads of keratin': 'Keratino siūlai',
  'about 7 nm thick': 'apie 7 nm storio',
  '0.015 mm, about a fifth of one of ours': '0,015 mm, maždaug penktadalis mūsiškio',
  'Red cells in a cubic millimetre': 'Raudonųjų ląstelių kubiniame milimetre',
  'about 5 million': 'apie 5 mln.',
  'Haemoglobin in one red cell': 'Hemoglobinas vienoje raudonojoje ląstelėje',
  'about 270 million molecules': 'apie 270 mln. molekulių',
  'DNA in one nucleus': 'DNR viename branduolyje',
  'about 2 metres, in 46 pieces': 'apie 2 metrai, 46 gabalai',
  'Beads it is wound around': 'Karoliukai, ant kurių ji apvyniota',
  'about 30 million, 0.000011 mm wide': 'apie 30 mln., 0,000011 mm pločio',
  'Molecules in this drop': 'Molekulių šiame laše',
  'about 2,300,000,000,000,000,000,000': 'apie 2 300 000 000 000 000 000 000',
  '1,761, in a block that repeats': '1 761, pasikartojančiame bloke',
  'Share of cellulose in wood': 'Celiuliozės dalis medienoje',
  'about 40 to 50%': 'apie 40–50 %',
  'Bacteria in a gram of compost': 'Bakterijų grame komposto',
  'up to about 1,000,000,000': 'iki maždaug 1 000 000 000',
  'Ribosomes in one bacterium': 'Ribosomų vienoje bakterijoje',
  'thousands to tens of thousands': 'nuo tūkstančių iki dešimčių tūkstančių',
  '1.72 by 1.13 metres': '1,72 × 1,13 metro',
  'Thickness of a cell': 'Elemento storis',
  'about 0.16 mm': 'apie 0,16 mm',
  'Pyramids on it': 'Piramidės ant jo',
  'a few thousandths of a millimetre wide': 'kelių tūkstantųjų milimetro pločio',

  'Sodium to chlorine': 'Nuo natrio iki chloro',
  'Silicon to oxygen': 'Nuo silicio iki deguonies',
  'Iron to iron': 'Nuo geležies iki geležies',
  'Oxygen to hydrogen': 'Nuo deguonies iki vandenilio',
  'Magnesium to nitrogen': 'Nuo magnio iki azoto',
  'Carbon to carbon': 'Nuo anglies iki anglies',
  'Carbon to oxygen in the ring': 'Nuo anglies iki deguonies žiede',
  'Sulphur to sulphur': 'Nuo sieros iki sieros',
  'Iron to nitrogen': 'Nuo geležies iki azoto',
  'Carbon to oxygen': 'Nuo anglies iki deguonies',
  'Nitrogen to carbon': 'Nuo azoto iki anglies',
  'Silicon to silicon': 'Nuo silicio iki silicio',

  'Its place was measured with X-rays, in another crystal of the same kind.': 'Jo vieta išmatuota rentgeno spinduliais kitame tokios pat rūšies kristale.',
  'Its place comes from a simulation of melted quartz that cools down, with forces that are known to give the right distances.': 'Jo vieta gauta sumodeliavus vėstantį lydytą kvarcą su jėgomis, kurios, kaip žinoma, duoda teisingus atstumus.',
  'Its place was measured with neutrons, in another crystal of the same kind.': 'Jo vieta išmatuota neutronais kitame tokios pat rūšies kristale.',
  'Its place was measured with an electron microscope, in photosystem II of a pea.': 'Jo vieta išmatuota elektroniniu mikroskopu žirnio II fotosistemoje.',
  'Its place was measured with X-rays and neutrons, in a large crystal of cellulose.': 'Jo vieta išmatuota rentgeno spinduliais ir neutronais dideliame celiuliozės kristale.',
  'Its place comes from a simulation of a drop of water with one molecule of pigment, whose shape was measured with X-rays.': 'Jo vieta gauta sumodeliavus vandens lašą su viena pigmento molekule, kurios forma išmatuota rentgeno spinduliais.',
  'Its place was measured with X-rays, in keratin of skin. Hair has kinds of its own.': 'Jo vieta išmatuota rentgeno spinduliais odos keratine. Plaukai turi savų keratino rūšių.',
  'Its place in the molecule was measured with X-rays, in a crystal of human haemoglobin. Where the molecule lies comes from a computer.': 'Jo vieta molekulėje išmatuota rentgeno spinduliais žmogaus hemoglobino kristale. Kur yra pati molekulė, apskaičiavo kompiuteris.',
  'Its place in the bead was measured with X-rays, in a crystal of such beads. Where the bead lies comes from a computer.': 'Jo vieta karoliuke išmatuota rentgeno spinduliais tokių karoliukų kristale. Kur yra pats karoliukas, apskaičiavo kompiuteris.',
  'Its place comes from a simulation of water at 15 °C, with forces that are known to give the right distances.': 'Jo vieta gauta sumodeliavus 15 °C vandenį su jėgomis, kurios, kaip žinoma, duoda teisingus atstumus.',
  'Its place in the thread was measured with X-rays and neutrons, in a purer piece of cellulose. How the threads stand is made up.': 'Jo vieta siūle išmatuota rentgeno spinduliais ir neutronais grynesniame celiuliozės gabalėlyje. Kaip siūlai stovi, išgalvota.',
  'Its place in the ribosome was measured with an electron microscope. Where the ribosome lies is made up.': 'Jo vieta ribosomoje išmatuota elektroniniu mikroskopu. Kur yra pati ribosoma, išgalvota.',

  // --- What each atom does
  'It has given one electron away to a chlorine atom.': 'Vieną elektroną jis atidavė chloro atomui.',
  'It has taken one electron from a sodium atom.': 'Vieną elektroną jis paėmė iš natrio atomo.',
  'It holds on to four oxygen atoms.': 'Jis laikosi įsikibęs į keturis deguonies atomus.',
  'It links two silicon atoms.': 'Jis jungia du silicio atomus.',
  'It has eight nearest neighbours, all of them iron.': 'Artimiausių kaimynų jis turi aštuonis, ir visi jie – geležis.',
  'It fills a hollow in a frame of silicon, aluminium and oxygen, and holds it together with its charge.': 'Jis užpildo ertmę silicio, aliuminio ir deguonies karkase ir savo krūviu jį suriša.',
  'It sits where a silicon atom could have been, and holds on to four oxygen atoms.': 'Jis yra ten, kur galėjo būti silicio atomas, ir laikosi įsikibęs į keturis deguonies atomus.',
  'It links two atoms of silicon or aluminium.': 'Jis jungia du silicio arba aliuminio atomus.',
  'It holds on to four oxygen atoms, as in a crystal, but no two of these groups are turned alike.': 'Kaip ir kristale, jis laikosi įsikibęs į keturis deguonies atomus, bet nė dvi tokios grupės nėra pasuktos vienodai.',
  'It has given away two electrons, and lies between two layers of oxygen.': 'Jis atidavė du elektronus ir yra tarp dviejų deguonies sluoksnių.',
  'It holds on to one hydrogen atom, and lies next to three of calcium.': 'Jis laiko vieną vandenilio atomą ir yra greta trijų kalcio atomų.',
  'It is bound to one oxygen atom, and points away from the layer of calcium.': 'Jis prijungtas prie vieno deguonies atomo ir nukreiptas nuo kalcio sluoksnio.',
  'It sits in the middle of a chlorophyll, held by four nitrogen atoms. Chlorophyll catches the light, and makes leaves green.': 'Jis yra chlorofilo viduryje, laikomas keturių azoto atomų. Chlorofilas gaudo šviesą ir nudažo lapus žaliai.',
  'It is part of a chlorophyll, which catches the light, and makes leaves green.': 'Jis priklauso chlorofilui, kuris gaudo šviesą ir nudažo lapus žaliai.',
  'It is part of a carotenoid, which helps to catch light, and protects the leaf from too much of it.': 'Jis priklauso karotinoidui, kuris padeda gaudyti šviesą ir saugo lapą nuo jos pertekliaus.',
  'It is part of a fat of the membrane that holds everything in place.': 'Jis priklauso membranos riebalui, kuris viską laiko vietoje.',
  'It belongs to a molecule of water. Its two hydrogen atoms were not seen.': 'Jis priklauso vandens molekulei. Dviejų jos vandenilio atomų nesimatė.',
  'It is part of a group of four manganese atoms, one of calcium and five of oxygen that takes water apart. Groups like this one made the oxygen in the air.':
    'Jis priklauso keturių mangano, vieno kalcio ir penkių deguonies atomų grupei, kuri skaido vandenį. Tokios grupės pagamino ore esantį deguonį.',
  'It is part of a molecule that takes electrons and passes them on.': 'Jis priklauso molekulei, kuri paima elektronus ir perduoda juos toliau.',
  'It lies between the places where electrons are passed on.': 'Jis yra tarp vietų, kuriose perduodami elektronai.',
  'It lies close to the group that splits water.': 'Jis yra netoli vandenį skaidančios grupės.',
  'It is part of the protein that holds the chlorophyll in place.': 'Jis priklauso baltymui, kuris laiko chlorofilą vietoje.',
  'It is part of a ring of sugar. Many such rings in a row make a chain of cellulose.': 'Jis priklauso cukraus žiedui. Daugybė tokių žiedų iš eilės sudaro celiuliozės grandinę.',
  'It is part of a sugar, or links one sugar to the next.': 'Jis priklauso cukrui arba jungia vieną cukrų su kitu.',
  'It is bound to a carbon atom of a sugar. Those that belong on oxygen, and hold on to the next chain, were not listed.': 'Jis prijungtas prie cukraus anglies atomo. Tie, kurie turėtų būti prie deguonies ir laikytis įsikibę į kitą grandinę, nebuvo surašyti.',
  'It is part of cyanidin, a pigment that colours many red and purple flowers.': 'Jis priklauso cianidinui – pigmentui, nudažančiam daugybę raudonų ir purpurinių gėlių.',
  'It belongs to a molecule of water, and holds on to two hydrogen atoms.': 'Jis priklauso vandens molekulei ir laiko du vandenilio atomus.',
  'It belongs to a molecule of water, and is bound to its oxygen atom.': 'Jis priklauso vandens molekulei ir yra prijungtas prie jos deguonies atomo.',
  'It is part of keratin. Hair has many pairs of sulphur atoms that tie one molecule to the next, and they make it strong.': 'Jis priklauso keratinui. Plauke daug sieros atomų porų, kurios suriša vieną molekulę su kita, todėl jis tvirtas.',
  'It is part of keratin, the protein that hair, nails and skin are made of.': 'Jis priklauso keratinui – baltymui, iš kurio sudaryti plaukai, nagai ir oda.',
  'It belongs to a molecule of water in the crystal. Its two hydrogen atoms were not seen.': 'Jis priklauso kristale esančiai vandens molekulei. Dviejų jos vandenilio atomų nesimatė.',
  'It sits in the middle of a haem, and can hold one molecule of oxygen from the air. This iron makes blood red.': 'Jis yra hemo viduryje ir gali laikyti vieną oro deguonies molekulę. Ši geležis nudažo kraują raudonai.',
  'It is part of a haem, the flat ring that holds the iron. Each haemoglobin has four of them.': 'Jis priklauso hemui – plokščiam žiedui, kuris laiko geležį. Kiekvienas hemoglobinas turi keturis tokius.',
  'It is part of a molecule of oxygen from the air, which holds on to the iron until the blood reaches a place that needs it.': 'Jis priklauso oro deguonies molekulei, kuri laikosi prie geležies, kol kraujas pasiekia vietą, kur jos reikia.',
  'It is part of the protein that folds around the haem, and lets go of the oxygen where there is little of it.': 'Jis priklauso baltymui, kuris apgaubia hemą ir paleidžia deguonį ten, kur jo mažai.',
  'It links one sugar to the next in the backbone of DNA.': 'Jis jungia vieną cukrų su kitu DNR stuburo grandinėje.',
  'It is part of DNA, wound around a bead of protein. The order of its four kinds of letters is the plan of the whole body.': 'Jis priklauso DNR, apvyniotai aplink baltymo karoliuką. Keturių jos raidžių tvarka yra viso kūno planas.',
  'It is part of the DNA that leads from one bead to the next.': 'Jis priklauso DNR atkarpai, vedančiai nuo vieno karoliuko prie kito.',
  'It is part of a histone. Eight of them make the bead that DNA is wound around.': 'Jis priklauso histonui. Aštuoni histonai sudaro karoliuką, aplink kurį apvyniota DNR.',
  'It holds two hydrogen atoms of its own, and pulls at those of the molecules around it.': 'Jis laiko du savo vandenilio atomus ir traukia aplinkinių molekulių vandenilį.',
  'It is bound to one oxygen atom, and leans towards that of another molecule. That holds water together.': 'Jis prijungtas prie vieno deguonies atomo ir linksta prie kitos molekulės deguonies. Taip vanduo laikosi drauge.',
  'It is part of a ring of sugar. Many thousands of such rings in a row make one molecule of cellulose.': 'Jis priklauso cukraus žiedui. Daug tūkstančių tokių žiedų iš eilės sudaro vieną celiuliozės molekulę.',
  'It is bound to a carbon atom of a sugar. Those that belong on oxygen were not listed.': 'Jis prijungtas prie cukraus anglies atomo. Tie, kurie turėtų būti prie deguonies, nebuvo surašyti.',
  'It is part of a protein that this ribosome was building. It leaves through a tunnel, as fast as it grows.': 'Jis priklauso baltymui, kurį ši ribosoma kaip tik gamino. Augdamas baltymas lenda lauk pro tunelį.',
  'It is part of the copy of a gene that says which piece comes next, or of a carrier that brings that piece.': 'Jis priklauso geno kopijai, kuri pasako, kuri dalelė bus kita, arba nešėjui, kuris tą dalelę atneša.',
  'It is part of the RNA that makes up most of a ribosome, and links the pieces of a protein.': 'Jis priklauso RNR, kuri sudaro didžiąją ribosomos dalį ir sujungia baltymo dalis.',
  'It is part of one of the many small proteins that hold a ribosome in shape.': 'Jis priklauso vienam iš daugelio mažų baltymų, kurie palaiko ribosomos formą.',
  'It holds on to four other silicon atoms, as carbon does in a diamond. Light can knock one of the electrons between them loose.': 'Jis laikosi įsikibęs į keturis kitus silicio atomus, kaip anglis deimante. Šviesa gali išmušti vieną iš tarp jų esančių elektronų.',

  // --- What an atom is part of
  chlorophyll: 'chlorofilas',
  carotene: 'karotinas',
  fat: 'riebalas',
  water: 'vanduo',
  'group that splits water': 'vandenį skaidanti grupė',
  'carrier of electrons': 'elektronų nešėjas',
  protein: 'baltymas',
  pigment: 'pigmentas',
  keratin: 'keratinas',
  haem: 'hemas',
  'oxygen it carries': 'nešamas deguonis',
  DNA: 'DNR',
  'DNA between': 'DNR tarp karoliukų',
  'new protein': 'gaminamas baltymas',
  'RNA with the plan': 'RNR su planu',
  'RNA of the ribosome': 'ribosomos RNR',
  'protein of the ribosome': 'ribosomos baltymas',

  Brain: 'Smegenys',
  'the brain': 'smegenys',
  'A human brain on a bench in the garden. The bench is made up, and the brain is real: a person gave their body to science, and all of it was scanned with X-rays. Further in are scans of a piece of another human brain and of a mouse, and at the end a protein that helps us learn.':
    'Žmogaus smegenys ant darbastalio sode. Darbastalis išgalvotas, o smegenys tikros: žmogus paaukojo savo kūną mokslui, ir jos visos nuskenuotos rentgeno spinduliais. Giliau – kito žmogaus smegenų gabalėlio ir pelės smegenų skenavimai, o gale – baltymas, padedantis mums mokytis.',
  'Nerve cells': 'Nervinės ląstelės',
  'about 86 billion': 'apie 86 mlrd.',
  'Synapses in a cubic millimetre': 'Sinapsės kubiniame milimetre',
  'about 150 million': 'apie 150 mln.',
  'Atoms in the receptor': 'Atomai receptoriuje',
  '24,600, without hydrogen': '24 600, be vandenilio',
  'Its place was measured with an electron microscope, in a receptor made after the human plan.':
    'Jo vieta išmatuota elektroniniu mikroskopu receptoriuje, pagamintame pagal žmogaus planą.',
  'It belongs to one of the two parts of the receptor that hold on to glycine. The channel only opens while glycine and glutamate are both there.':
    'Jis priklauso vienai iš dviejų receptoriaus dalių, prie kurių jungiasi glicinas. Kanalas atsiveria tik tada, kai yra ir glicino, ir glutamato.',
  'It belongs to one of the two parts of the receptor that hold on to glutamate, the most common messenger in the brain.':
    'Jis priklauso vienai iš dviejų receptoriaus dalių, prie kurių jungiasi glutamatas – dažniausia smegenų signalinė medžiaga.',
  'It is part of a sugar on the outside of the receptor. Many proteins on the skin of cells carry some.':
    'Jis priklauso cukrui receptoriaus išorėje. Tokių turi daug ląstelių paviršiaus baltymų.',
  Heart: 'Širdis',
  'the heart': 'širdis',
  'A human heart on a bench in the garden. The bench is made up, and the heart is real: a person gave their body to science, and all of it was scanned with X-rays. Further in is a scan of the heart of a mouse, and at the end the motor that makes a human heart beat.':
    'Žmogaus širdis ant darbastalio sode. Darbastalis išgalvotas, o širdis tikra: žmogus paaukojo savo kūną mokslui, ir ji visa nuskenuota rentgeno spinduliais. Giliau – pelės širdies skenavimas, o gale – variklis, dėl kurio plaka žmogaus širdis.',
  'Beats in a day': 'Dūžiai per parą',
  'about 100,000': 'apie 100 000',
  'Steps of one motor': 'Vieno variklio žingsniai',
  'about 0.00001 mm long': 'apie 0,00001 mm ilgio',
  'Atoms in the motor and its thread': 'Atomai variklyje ir jo siūle',
  '23,228, without hydrogen': '23 228, be vandenilio',
  'Magnesium to oxygen': 'Nuo magnio iki deguonies',
  'Its place was measured with an electron microscope, in proteins of a human heart.':
    'Jo vieta išmatuota elektroniniu mikroskopu žmogaus širdies baltymuose.',
  'It sits in the engine of the motor, and holds the fuel in place while that is being split.':
    'Jis yra variklio viduje ir laiko kurą vietoje, kol šis skaldomas.',
  'It holds the spent fuel in place inside a bead of actin.': 'Jis laiko panaudotą kurą aktino karoliuko viduje.',
  'It is part of myosin, the motor. Billions of billions of them pull at the same time when a heart beats.':
    'Jis priklauso miozinui – varikliui. Širdžiai plakant, vienu metu traukia milijardai milijardų tokių.',
  'It is part of actin, the thread that the motor pulls at. It is made of beads in two twisted rows.':
    'Jis priklauso aktinui – siūlui, kurį traukia variklis. Siūlas sudarytas iš karoliukų dviem susuktomis eilėmis.',
  'It is part of tropomyosin, a cord along the thread. While the heart rests, it lies in the way of the motor.':
    'Jis priklauso tropomiozinui – virvelei išilgai siūlo. Kol širdis ilsisi, ji varikliui užstoja kelią.',
  'It is part of ADP, which is left of the fuel once it has been used. Once it falls out, the motor lets go and can take its next step.':
    'Jis priklauso ADP – tam, kas lieka iš panaudoto kuro. Jam iškritus, variklis paleidžia siūlą ir gali žengti kitą žingsnį.',
  Lung: 'Plautis',
  'the lung': 'plautis',
  'A human lung on a bench in the garden. The bench is made up, and the lung is real: a person gave their body to science, and all of it was scanned with X-rays. Further in are scans of the airway of another person and of a tail that is built like the hairs in there, and at the end a tube out of such a hair.':
    'Žmogaus plautis ant darbastalio sode. Darbastalis išgalvotas, o plautis tikras: žmogus paaukojo savo kūną mokslui, ir jis visas nuskenuotas rentgeno spinduliais. Giliau – kito žmogaus kvėpavimo takų ir uodegėlės, sudarytos kaip jų plaukeliai, skenavimai, o gale – tokio plaukelio vamzdelis.',
  'Air sacs in two lungs': 'Oro pūslelės dviejuose plaučiuose',
  'about 480 million': 'apie 480 mln.',
  'Cilia on one cell': 'Blakstienėlės ant vienos ląstelės',
  'about 200': 'apie 200',
  'Atoms in this piece of the tube': 'Atomai šiame vamzdelio gabalėlyje',
  '1,265,783, without hydrogen. The 41,354 at the opening are drawn': '1 265 783, be vandenilio. Nupiešti prie angos esantys 41 354',
  'Its place was measured with an electron microscope, in cilia of a human airway.':
    'Jo vieta išmatuota elektroniniu mikroskopu žmogaus kvėpavimo takų blakstienėlėse.',
  'It holds a molecule of fuel in place between two bricks of the tube.': 'Jis laiko kuro molekulę tarp dviejų vamzdelio kaladėlių.',
  'It is part of alpha tubulin, one of the two kinds of brick that the wall of the tube is made of.':
    'Jis priklauso alfa tubulinui – vienai iš dviejų rūšių kaladėlių, iš kurių sudaryta vamzdelio sienelė.',
  'It is part of beta tubulin, one of the two kinds of brick that the wall of the tube is made of.':
    'Jis priklauso beta tubulinui – vienai iš dviejų rūšių kaladėlių, iš kurių sudaryta vamzdelio sienelė.',
  'It is part of GTP or of what is left of it. The bricks need it to join up into a tube.':
    'Jis priklauso GTP arba tam, kas iš jo liko. Kaladėlėms jo reikia, kad susijungtų į vamzdelį.',
  'It is part of one of more than thirty other proteins. They line the tube, so that it does not break when the cilium beats.':
    'Jis priklauso vienam iš daugiau nei trisdešimties kitų baltymų. Jie iškloja vamzdelį, kad blakstienėlei plakant jis nesulūžtų.',
  Kidney: 'Inkstas',
  'the kidney': 'inkstas',
  'A human kidney on a bench in the garden. The bench is made up, and the kidney is real: a person gave their body to science, and all of it was scanned with X-rays. Further in are scans of the filters of two mice, and at the end the protein that the filter is woven from.':
    'Žmogaus inkstas ant darbastalio sode. Darbastalis išgalvotas, o inkstas tikras: žmogus paaukojo savo kūną mokslui, ir jis visas nuskenuotas rentgeno spinduliais. Giliau – dviejų pelių inkstų filtrų skenavimai, o gale – baltymas, iš kurio išaustas filtras.',
  'Filters in one kidney': 'Filtrai viename inkste',
  'about a million': 'apie milijoną',
  'Water that passes them in a day': 'Pro juos per parą prateka vandens',
  'about 180 litres, nearly all of which is taken back': 'apie 180 litrų, beveik visas grąžinamas atgal',
  'Atoms in one block of the crystal': 'Atomai viename kristalo bloke',
  '50,176, without hydrogen': '50 176, be vandenilio',
  'Chlorine to oxygen': 'Nuo chloro iki deguonies',
  'Its place was measured with X-rays, in a crystal of human collagen.': 'Jo vieta išmatuota rentgeno spinduliais žmogaus kolageno kristale.',
  'It is a chloride, as in table salt. Several of them hold the ends of two threads together. Without chloride the mat falls apart.':
    'Tai chloridas, kaip ir valgomojoje druskoje. Keli tokie laiko kartu dviejų siūlų galus. Be chlorido kilimėlis subyra.',
  'It is part of the end of a thread of collagen, where it joins up with the next one. People in whom it is built wrongly can lose their kidneys.':
    'Jis priklauso kolageno siūlo galui, kuriuo šis jungiasi su kitu. Žmonės, kurių kūne jis sudarytas netaisyklingai, gali netekti inkstų.',
  'It is part of a glycol from the liquid that the crystal grew in. There is none in a kidney.':
    'Jis priklauso glikoliui iš skysčio, kuriame augo kristalas. Inkste jo nėra.',
  'Rotten apple': 'Supuvęs obuolys',
  'the rotten apple': 'supuvęs obuolys',
  'Half a rotten apple on the compost. The compost is made up, and the apple is real: it is one of 120 that were scanned with X-rays after eight months in a store. Most were still fine, and this one got the worst mark there was. Further in are pictures of other apples, of the mould that spoils them, and of bacteria that make vinegar. Zooming in leads to the enzyme that they do it with.':
    'Pusė supuvusio obuolio ant komposto. Kompostas išgalvotas, o obuolys tikras: tai vienas iš 120, kurie po aštuonių mėnesių sandėlyje nuskenuoti rentgeno spinduliais. Dauguma tebebuvo geri, o šis gavo blogiausią įmanomą įvertinimą. Giliau – kitų obuolių, juos gadinančio pelėsio ir actą gaminančių bakterijų vaizdai. Artindami pasieksite fermentą, kuriuo jos tai daro.',
  'Air in a healthy apple': 'Oras sveikame obuolyje',
  'about a quarter of it': 'apie ketvirtis tūrio',
  'Time in the store': 'Laikytas sandėlyje',
  'eight months, at 4 °C': 'aštuonis mėnesius, 4 °C temperatūroje',
  'Atoms in one of the enzymes': 'Atomai viename fermente',
  '9,943, without hydrogen': '9943, be vandenilio',
  'Calcium to oxygen': 'Nuo kalcio iki deguonies',
  'Its place was measured with an electron microscope, in the enzyme of a relative of these bacteria.': 'Jo vieta išmatuota elektroniniu mikroskopu šių bakterijų giminaitės fermente.',
  'It is the calcium in the middle of the engine. It holds the alcohol in place, and makes it easier to pull hydrogen off it.':
    'Tai kalcis pačiame variklio viduryje. Jis laiko alkoholį vietoje ir padeda atplėšti nuo jo vandenilį.',
  'It is part of PQQ, the engine of this enzyme. It takes two electrons from each molecule of alcohol.':
    'Jis priklauso PQQ, šio fermento varikliui. Iš kiekvienos alkoholio molekulės šis paima po du elektronus.',
  'It is part of one of four haems, flat rings that hold an iron. The electrons jump from one iron to the next.':
    'Jis priklauso vienam iš keturių hemų – plokščių žiedų, laikančių geležį. Elektronai šokinėja nuo vienos geležies prie kitos.',
  'It is part of ubiquinone, a molecule in the skin of the bacterium. It picks up the electrons at the end of the wire.':
    'Jis priklauso ubichinonui, bakterijos membranoje esančiai molekulei. Ji laido gale paima elektronus.',
  'It is part of the largest of three proteins that make up the enzyme. The alcohol goes in here.':
    'Jis priklauso didžiausiam iš trijų fermento baltymų. Čia patenka alkoholis.',
  'It is part of the protein that holds three of the four irons. Through them electrons run like through a wire.':
    'Jis priklauso baltymui, laikančiam tris iš keturių geležies atomų. Jais elektronai bėga kaip laidu.',
  'It is part of the smallest of three proteins that make up the enzyme. It lies against the largest one.':
    'Jis priklauso mažiausiam iš trijų fermento baltymų. Jis prigludęs prie didžiausiojo.',
};

/** Other words that find them in the search box. */
const ALSO: Record<string, string> = {
  'sodium chloride': 'natrio chloridas',
  'salt shaker': 'druskinė',
  table: 'stalas',
  quartz: 'kvarcas',
  sandpit: 'smėlio dėžė',
  'iron gate': 'geležiniai vartai',
  metal: 'metalas',
  granite: 'granitas',
  boulder: 'riedulys',
  stone: 'akmuo',
  feldspar: 'lauko špatas',
  mineral: 'mineralas',
  window: 'langas',
  pane: 'lango stiklas',
  'cold frame': 'šiltlysvė',
  greenhouse: 'šiltnamis',
  silica: 'silicio dioksidas',
  cement: 'cementas',
  path: 'takas',
  slab: 'plokštė',
  paving: 'grindinys',
  'calcium hydroxide': 'kalcio hidroksidas',
  portlandite: 'portlanditas',
  tree: 'medis',
  maple: 'klevas',
  chloroplast: 'chloroplastas',
  photosystem: 'fotosistema',
  'plant cell': 'augalo ląstelė',
  'blade of grass': 'žolės stiebelis',
  lawn: 'veja',
  reed: 'nendrė',
  cellulose: 'celiuliozė',
  'cell wall': 'ląstelės sienelė',
  sugar: 'cukrus',
  'flower bed': 'gėlynas',
  flower: 'gėlė',
  petal: 'žiedlapis',
  gilia: 'gilija',
  cyanidin: 'cianidinas',
  anthocyanin: 'antocianinas',
  mouse: 'pelė',
  skin: 'oda',
  'hair root': 'plauko šaknis',
  follicle: 'folikulas',
  'glass slide': 'objektinis stiklelis',
  blood: 'kraujas',
  'drop of blood': 'kraujo lašas',
  plaster: 'pleistras',
  'red cell': 'raudonoji ląstelė',
  'red blood cells': 'eritrocitai',
  haemoglobin: 'hemoglobinas',
  hemoglobin: 'hemoglobinas',
  'white cell': 'baltoji ląstelė',
  'white blood cells': 'leukocitai',
  'T cell': 'T ląstelė',
  lymphocyte: 'limfocitas',
  nucleus: 'branduolys',
  gene: 'genas',
  chromosome: 'chromosoma',
  nucleosome: 'nukleosoma',
  histone: 'histonas',
  rain: 'lietus',
  drop: 'lašas',
  'drop of rain': 'lietaus lašas',
  barrel: 'statinė',
  alga: 'dumblis',
  algae: 'dumbliai',
  microbes: 'mikrobai',
  chlamydomonas: 'chlamidomona',
  bacteria: 'bakterijos',
  fence: 'tvora',
  'wooden fence': 'medinė tvora',
  post: 'stulpas',
  timber: 'mediena',
  pine: 'pušis',
  poplar: 'tuopa',
  'tree ring': 'rievė',
  compost: 'kompostas',
  'compost heap': 'komposto krūva',
  soil: 'dirvožemis',
  earth: 'žemė',
  crumb: 'trupinys',
  bacterium: 'bakterija',
  bacillus: 'bacila',
  ribosome: 'ribosoma',
  RNA: 'RNR',
  'solar cell': 'saulės elementas',
  photovoltaic: 'fotovoltinis',
  electricity: 'elektra',
  sun: 'saulė',
  semiconductor: 'puslaidininkis',
  particle: 'dalelė',
  orbital: 'orbitalė',
  'electron cloud': 'elektronų debesis',
  'atomic nucleus': 'atomo branduolys',
  nucleon: 'nukleonas',
  gluon: 'gliuonas',
  'up quark': 'kylantysis kvarkas',
  'down quark': 'krintantysis kvarkas',
  'smallest thing': 'mažiausias dalykas',
  organ: 'organas',
  organs: 'organai',
  brain: 'smegenys',
  'human brain': 'žmogaus smegenys',
  'nerve cell': 'nervinė ląstelė',
  neuron: 'neuronas',
  synapse: 'sinapsė',
  receptor: 'receptorius',
  cortex: 'žievė',
  'grey matter': 'pilkoji medžiaga',
  anatomy: 'anatomija',
  bench: 'darbastalis',
  'human heart': 'žmogaus širdis',
  muscle: 'raumuo',
  myosin: 'miozinas',
  actin: 'aktinas',
  mitochondria: 'mitochondrijos',
  heartbeat: 'širdies plakimas',
  'human lung': 'žmogaus plautis',
  lungs: 'plaučiai',
  alveoli: 'alveolės',
  'air sac': 'oro pūslelė',
  airway: 'kvėpavimo takai',
  cilia: 'blakstienėlės',
  cilium: 'blakstienėlė',
  microtubule: 'mikrovamzdelis',
  tubulin: 'tubulinas',
  'human kidney': 'žmogaus inkstas',
  glomerulus: 'glomerulas',
  filter: 'filtras',
  collagen: 'kolagenas',
  urine: 'šlapimas',
  nephron: 'nefronas',
  'half for glycine': 'glicino pusė',
  'half for glutamate': 'glutamato pusė',
  'spent fuel': 'panaudotas kuras',
  tropomyosin: 'tropomiozinas',
  fuel: 'kuras',
  'alpha tubulin': 'alfa tubulinas',
  'beta tubulin': 'beta tubulinas',
  'protein inside the tube': 'baltymas vamzdelio viduje',
  glycol: 'glikolis',
  apple: 'obuolys',
  rot: 'puvinys',
  rotten: 'supuvęs',
  mould: 'pelėsis',
  mold: 'pelėsiai',
  'blue mould': 'mėlynasis pelėsis',
  penicillium: 'pelėjūnas',
  fungus: 'grybas',
  spore: 'spora',
  fruit: 'vaisius',
  bruise: 'sumušimas',
  vinegar: 'actas',
  engine: 'variklis',
  'large part': 'didžioji dalis',
  'part with the wire': 'dalis su laidu',
  'small part': 'mažoji dalis',
};

export const THINGS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(ATOMS).map(([english, shown]) => [`${english} ${BALLS[0]}`, `${shown} ${BALLS[1]}`])),
  ...ALSO,
  ...STEPS,
  ...CARDS,
};
