import type { Explanations } from '../explained';
import { LANDMARKS } from './lithuanianLandmarks';

/** The same topics as in english.ts, in Lithuanian. */
export const EXPLANATIONS: Explanations = {
  // --- Saulė ir jos planetos -----------------------------------------------
  Sun: [
    'Saulė – įkaitusių dujų, daugiausia vandenilio ir helio, kamuolys. Jos branduolyje, kur apie 15 milijonų laipsnių, vandenilis virsta heliu, ir kas sekundę maždaug keturi milijonai tonų medžiagos tampa energija. Ta energija daugybę tūkstančių metų skverbiasi į paviršių, o tada šviesa Žemę pasiekia vos per 8 minutes. Iš jos gyvena beveik visa, kas čia gyva. Saulei 4,6 milijardo metų, ir ji nugyveno maždaug pusę savo amžiaus.',
    'Saulė',
  ],
  Mercury: [
    'Mažiausia ir arčiausiai Saulės esanti planeta. Aplink Saulę ji apskrieja per 88 dienas, bet sukasi taip lėtai, kad viena para, nuo saulėtekio iki saulėtekio, ten trunka 176 dienas. Oro, kuris sulaikytų šilumą, beveik nėra, tad dieną būna apie 430 °C, o naktį −180 °C. Geležinis branduolys milžiniškas, apie 85 % planetos pločio. Gali būti, kad didelis smūgis kadaise nuplėšė didžiąją dalį jį gaubusių uolienų.',
    'Merkurijus (planeta)',
  ],
  Venus: [
    'Beveik tokia pat didelė kaip Žemė, bet karščiausia iš visų planetų: ir dieną, ir naktį apie 465 °C. Tirštas jos oras – beveik vien anglies dioksidas, kuris įleidžia saulės šviesą, bet neišleidžia šilumos. Tai iki kraštutinumo išaugęs šiltnamio efektas. Paviršiuje oras slegia taip, kaip jūra 900 metrų gylyje. Be to, Venera sukasi atbulai, todėl Saulė ten teka vakaruose.',
    'Venera (planeta)',
  ],
  Earth: [
    'Vienintelė vieta, kurioje tikrai yra gyvybė. Vanduo čia gali būti skystas, nes Žemė yra tinkamu atstumu nuo Saulės ir turi pakankamai oro. Jos pluta suskilusi į plokštes, kurios per metus pasislenka kelis centimetrus, iškelia kalnus ir maitina ugnikalnius. Giliai viduje maišosi išsilydžiusi geležis ir kuria magnetinį lauką, kuris atremia didelę dalį iš Saulės lekiančių dalelių. Žemė susidarė maždaug prieš 4,5 milijardo metų.',
    'Žemė',
  ],
  Moon: [
    'Mėnulis tikriausiai atsirado maždaug prieš 4,5 milijardo metų, kai į jauną Žemę trenkėsi Marso dydžio kūnas ir išsviedė uolienas į orbitą. Žemės trauka sulėtino jo sukimąsi, todėl matome vis tą pačią jo pusę. Tamsios lygumos – seniai išsiliejusi lava. Mėnulio trauka mūsų jūrose kelia potvynius ir atoslūgius. 1969–1972 metais juo vaikščiojo dvylika žmonių.',
    'Mėnulis',
  ],
  Mars: [
    'Marsas raudonas nuo rūdžių: jo dulkėse gausu geležies, susijungusios su deguonimi. Išdžiūvusios upių vagos ir ežerų dugnai rodo, kad daugiau nei prieš 3 milijardus metų ten tekėjo vanduo. Vėliau Marsas neteko didžiosios dalies oro. Vandens liko daugiausia ledo pavidalu, prie ašigalių ir po žeme. Olimpo kalnas, aukščiausias žinomas planetų ugnikalnis, iškilęs apie 22 km. Ar Marse kada nors buvo gyvybės, iki šiol nežinome.',
    'Marsas (planeta)',
  ],
  Jupiter: [
    'Didžiausia planeta: jos masė du su puse karto didesnė nei visų kitų planetų kartu. Tai daugiausia vandenilis ir helis, ir atsistoti ten nėra ant ko. Juostos – stiprių vėjų genami debesys. Didžioji Raudonoji Dėmė – už Žemę platesnė audra, stebima nuo XIX amžiaus. Keturis didžiausius palydovus, kuriuos 1610 metais pamatė Galilėjus, galima įžiūrėti pro žiūronus.',
    'Jupiteris (planeta)',
  ],
  Saturn: [
    'Vandenilio ir helio milžinas, pagal savo dydį toks lengvas, kad plūduriuotų vandenyje. Jo žiedai – nesuskaičiuojama daugybė ledo gabalų, nuo smulkių kruopelių iki namo dydžio luitų. Ryškieji žiedai daugiau nei dvigubai platesni už planetą, bet beveik visur vos kokių dešimties metrų storio. Galbūt tai suplėšyto palydovo ar kometos likučiai. Dėl jų amžiaus tebesiginčijama.',
    'Saturnas',
  ],
  Uranus: [
    'Uranas skrieja paguldytas ant šono, todėl kiekviename ašigalyje 42 metus šviesu, o paskui 42 metus tamsu. Gali būti, kad jį kadaise parvertė kažkas didelis. Po vandeniliu ir heliu slypi karštas, tankus vandens, amoniako ir metano mišinys. Ore esantis metanas sugeria raudoną šviesą, todėl planeta blyškiai melsvai žalia. Ją 1781 metais atrado Viljamas Heršelis. Tai pirmoji planeta, rasta teleskopu.',
    'Uranas (planeta)',
  ],
  Neptune: [
    'Tolimiausia planeta, nuo Saulės nutolusi 30 kartų toliau nei Žemė. Ją atrado skaičiuodami: Uranas judėjo ne visai taip, kaip turėtų, ir Urbenas Leverjė apskaičiavo, kur turi būti jį traukianti kita planeta. 1846 metais Johanas Galė nukreipė ten teleskopą ir rado ją tą pačią naktį. Jos vėjai – greičiausi iš visų Saulės planetų, iki maždaug 2 000 km/h. Vieni metai ten trunka 165 mūsų metus.',
    'Neptūnas (planeta)',
  ],
  'ground of Moon': [
    'Be oro ir lietaus čia beveik niekas nedyla. Prieš milijardus metų atsiradę krateriai tebėra, o astronautų pėdsakai gali išlikti milijonus metų. Krateris atsiranda, kai uoliena rėžiasi į paviršių daugelio kilometrų per sekundę greičiu ir sprogsta. Todėl beveik visi krateriai apvalūs, net jei uoliena atlėkė įstrižai. Pilkas dulkes paviršiuje sutrynė nesuskaičiuojami smulkūs smūgiai.',
    'Smūginis krateris',
  ],
  'ground of Mars': [
    'Retas oras po Marsą nešioja smulkias rūdžių spalvos dulkes, ir kartais jų audra apgaubia visą planetą. Šį paviršių formavo vanduo, ledas, vėjas ir lava: čia yra upių išgraužtų slėnių, kopų laukų ir ugnikalnių, daug aukštesnių už bet kurį Žemėje. Tokie aukšti jie užaugo todėl, kad Marso pluta neslenka, ir lava labai ilgai veržėsi toje pačioje vietoje.',
    'Marsas (planeta)',
  ],
  'ground of Mercury': [
    'Krateriai dengia didžiąją dalį Merkurijaus, nes nėra nei oro, kuris sustabdytų krintančius kūnus, nei lietaus, kuris nugludintų žymes. Ilgi skardžiai – tai raukšlės: geležiniam branduoliui vėstant visa planeta susitraukė keliais kilometrais, ir jos pluta susiraukšlėjo. Į kai kuriuos kraterius prie ašigalių Saulė niekada nešviečia. Juose yra ledo, ir tai planetoje, kuri arčiausiai Saulės.',
    'Merkurijus (planeta)',
  ],
  'ground of Venus': [
    'Iš viršaus šio paviršiaus niekas nemato, nes jį slepia tiršti debesys su sieros rūgštimi. Radaro bangos juos perskrodžia, ir daugiausia žinome iš kosminio aparato „Magellan“, kuris XX a. paskutinio dešimtmečio pradžioje sudarė jo žemėlapį. Didžiąją dalį dengia ugnikalniai ir lavos lygumos. Kraterių nedaug, tad paviršius, palyginti su kitomis planetomis, turėtų būti jaunas, galbūt kokių 500 milijonų metų. Nė vienas nusileidęs aparatas čia neveikė daug ilgiau nei dvi valandas.',
    'Venera (planeta)',
  ],
  'ground of gas': [
    'Čia nėra žemės po kojomis. Tai, kas atrodo kaip paviršius, tėra debesų viršus. Giliau dujos vis tirštesnės ir karštesnės, kol ima priminti skystį, ir niekur nėra ribos, ant kurios būtų galima atsistoti. 1995 metais į Jupiterį nusileido kosminio aparato „Galileo“ zondas. Jis siuntė duomenis maždaug valandą, kol jį sustabdė karštis ir slėgis.',
    'Jupiteris (planeta)',
  ],

  Phobos: [
    'Didesnysis iš dviejų Marso palydovų, apie 27 km ilgio ir panašus į bulvę. Galbūt tai Marso pagautas asteroidas, o gal krūva to, kas pakilo kažkam atsitrenkus į Marsą. Jis skrieja vos 6 000 km virš paviršiaus: joks kitas palydovas nėra taip arti savo planetos. Per visą jį eina ilgi grioveliai, ir niekas tiksliai nežino, iš kur jie. Japonijos zondas turėtų parvežti jo gabalėlį.',
  ],
  Io: [
    'Iš visų žinomų pasaulių daugiausia ugnikalnių turi Ijo. Jį traukia Jupiteris ir palydovai Europa bei Ganimedas, todėl kiekvieno rato metu jo forma pakinta iki 100 metrų. Ta trintis jį taip įkaitina, kad viduje lydosi uolienos. Jo spalvos yra įvairių atspalvių siera, kurią išmetė ugnikalniai. Ijo maždaug tokio pat dydžio ir svorio kaip mūsų Mėnulis.',
  ],
  Europa: [
    'Uolienų rutulys su ledo kevalu, truputį mažesnis už mūsų Mėnulį. Po ledu, atrodo, yra sūraus vandens vandenynas, kuriam neleidžia užšalti Jupiterio trauka: kiekvieno rato metu ji truputį lanksto palydovą. Ledas beveik be kraterių, vadinasi, jaunas, ir visas išraižytas plyšių. Kur vanduo liečiasi su šilta uola, gali būti visko, ko reikia gyvybei. Todėl Europa – viena geriausių vietų jos ieškoti.',
  ],
  Ganymede: [
    'Didžiausias palydovas Saulės sistemoje. Jį sudaro maždaug po lygiai uolienų ir ledo, o geležies branduolys sukuria magnetinį lauką. Tamsusis paviršius yra maždaug 4 milijardų metų amžiaus ir pilnas kraterių. Šviesusis jaunesnis: ten ledas suplyšo ir išsitempė į ilgas vagas. Galilėjas Ganimedą atrado 1610 m. vienu pirmųjų teleskopų, kartu su palydovais Ijo, Europa ir Kalista.',
  ],
  Callisto: [
    'Beveik tokio pat dydžio kaip Merkurijus, bet triskart lengvesnė, nes pusę jos sudaro ledas. Kalista taip toli nuo Jupiterio, kad jos niekada neminkė ir nekaitino, kaip arčiau esančių palydovų. Todėl nuo jos susidarymo, be smūgių, ten beveik nieko neįvyko. Senas jos paviršius yra vienas tamsiausių tarp didžiųjų palydovų, o kiekvienas naujas krateris švyti kaip šviesi gryno ledo dėmė.',
  ],
  Mimas: [
    'Mažiausias ir artimiausias iš apvaliųjų Saturno palydovų, beveik visas iš ledo. Didžiulis jo krateris pavadintas Viljamo Heršelio, kuris palydovą atrado 1789 m., vardu. Smūgis tikriausiai jį vos nesudaužė: priešingoje pusėje matyti įtrūkimai. Mimo trauka taip pat palaiko tarpą Saturno žieduose, Kasinio plyšį, kurį pro gerą teleskopą galima pamatyti iš Žemės.',
  ],
  Enceladus: [
    'Mažas šviesus palydovas su vandenynu po ledu. Prie pietų ašigalio yra keturi ilgi plyšiai, vadinami tigro dryžiais, pro kuriuos trykšta vanduo ir garai. Šilumą tam teikia Saturno trauka, kuri kiekvieno rato metu lanksto palydovą. Pursluose zondas „Cassini“ rado šiltų versmių vandenyno dugne požymių. Žemėje tokios versmės pilnos gyvybės.',
  ],
  Tethys: [
    'Beveik gryno ledo palydovas, maždaug 1 060 km skersmens. Jame išsiskiria du dalykai: didžiulis seklus Odisėjo krateris, kurio dugnas vėl išlinko taip pat kaip pats palydovas, ir slėnis, besidriekiantis beveik nuo ašigalio iki ašigalio. Slėnis galėjo atsiverti, kai viduje užšalęs vanduo praplėšė plutą. Šį palydovą 1684 m. atrado Džovanis Kasinis.',
  ],
  Dione: [
    'Ledo palydovas su dideliu uolienų branduoliu, maždaug 1 120 km skersmens. Priekinė pusė pilna kraterių, o galinę kerta šviesūs skardžiai, kur suskilo pluta. Kai kurios lygumos glotnios, tad ten kadaise galėjo tekėti ir sušalti vanduo. Giliai viduje gal net yra vandenynas. Dionę 1684 m. atrado Džovanis Kasinis.',
  ],
  Rhea: [
    'Antras pagal dydį Saturno palydovas: maždaug 1 530 km skersmens ledo rutulys su trupučiu uolienų. Jis atrodo beveik taip pat kaip prieš milijardus metų: krateriai guli ant kraterių. Šviesus tinklas vienoje pusėje yra ledo skardžiai, tokie kaip Dionėje. Kurį laiką manyta, kad Rėja gali turėti savo žiedų, bet zondas „Cassini“ jų ieškojo ir nerado.',
  ],
  Titan: [
    'Vienintelis palydovas, turintis tirštą orą: jis, kaip ir mūsų, daugiausia iš azoto, bet slegia dar stipriau. Saulės šviesa jame esantį metaną paverčia oranžine migla, kuri slepia paviršių. Metanas atlieka ir tą vaidmenį, kurį Žemėje atlieka vanduo: iškrinta lietumi, išgraužia slėnius ir pripildo ežerus prie ašigalių. Pats paviršius yra vandens ledas, kietas kaip uola. 2005 m. ten nusileido zondas „Huygens“.',
  ],
  Iapetus: [
    'Palydovas dviem veidais. Ant priekinės pusės krinta tamsios dulkės iš tolimesnio palydovo. Tamsus paviršius saulėje labiau įšyla, todėl ledas ten garuoja ir nusėda kitoje pusėje: tamsioji pusė vis tamsėja, o šviesioji vis šviesėja. Palei pusiaują eina iki 20 km aukščio ketera. Galbūt tai nukritusio žiedo liekanos.',
  ],
  Triton: [
    'Vienintelis didelis palydovas, skriejantis prieš savo planetos sukimąsi. Vadinasi, jis negalėjo ten susidaryti: Neptūnas jį pagavo, o anksčiau tai tikriausiai buvo pasaulis kaip Plutonas. Jo paviršius yra sušalęs azotas, vanduo ir anglies dioksidas, beveik be kraterių, taigi jaunas. Dalis jo panaši į meliono žievę. Viskas, kas žinoma iš arti, yra iš „Voyager 2“, praskriejusio 1989 m.',
  ],
  Charon: [
    'Didžiausias Plutono palydovas, perpus siauresnis už patį Plutoną. Jie tikriausiai susiporavo seniai, po lėto susidūrimo. Palei vidurį juosia kanjonai, gilesni už Didįjį kanjoną: viduje vanduo užšalo, išsiplėtė ir suplėšė plutą. Charoną 1978 m. atrado Džeimsas Kristis kaip gumbą neryškiose Plutono nuotraukose. „New Horizons“ praskriejo 2015 m. ir gerai pamatė vieną jo pusę.',
  ],
  Pluto: [
    'Nykštukinė planeta iš uolienų ir ledo, kurią 1930 m. atrado Klaidas Tombo. Ji buvo laikoma devintąja planeta iki 2006 m., kai už Neptūno atrasta tiek panašių, kad jos gavo atskirą pavadinimą. „New Horizons“ praskriejo 2015 m. ir rado vandens ledo kalnų, azoto ledynų ir ploną melsvą miglą. Metai ten trunka 248 mūsiškius, ir 20 iš jų Plutonas būna arčiau Saulės nei Neptūnas.',
  ],
  Ceres: [
    'Didžiausias kūnas tarp Marso ir Jupiterio, maždaug 940 km skersmens, ir vienintelė nykštukinė planeta taip arti Saulės. Maždaug ketvirtis jos yra vanduo, beveik visas ledas, o giliai gal dar yra ir sūraus vandens. Zondas „Dawn“ aplink ją skriejo nuo 2015 iki 2018 m. ir rado šviesių druskos dėmių bei vienišą ledo ugnikalnį. Cererą pirmąją 1801 m. dieną atrado Džuzepė Piacis.',
  ],
  Vesta: [
    'Antras pagal masę asteroidų juostos kūnas, maždaug 525 km skersmens. Tai vienas pirmųjų susidariusių mažų pasaulių. Jis taip įkaito, kad išsilydė: geležis nugrimzdo į vidurį, o viršuje tekėjo lava. Paskui jis nustojo augti. Du didžiuliai smūgiai pietuose išmetė į kosmosą tiek uolienų, kad jų gabalų iki šiol nukrinta į Žemę. Zondas „Dawn“ aplink Vestą skriejo 2011 ir 2012 m.',
  ],
  Bennu: [
    'Biri tamsių nuolaužų krūva, vos apie 490 metrų skersmens. Ji vėl susitelkė sudužus didesniam asteroidui. Maždaug kas šešerius metus Benu priartėja prie Žemės. Zondas „OSIRIS-REx“ aplink jį skriejo nuo 2018 m. pabaigos, į žemėlapį įtraukė kiekvieną už futbolo kamuolį didesnį akmenį, o 2023 m. parvežė truputį jo grunto. Benu yra gerokai mažiausias iš čia parodytų pasaulių.',
  ],
  'ground of ice': [
    'Taip toli nuo Saulės vanduo yra tarsi uoliena. Iš jo sudarytas paviršius, kalnai ir skardžiai. Krateriai rodo, koks paviršius senas: kur jų daug, ten milijardus metų niekas jų neužklojo. Kur mažai, ten paviršius atsinaujino. Tai galėjo padaryti iškilęs ir sušalęs vanduo arba ledas, lėtai tekėjęs kaip ledynai. Laikui bėgant ledą tamsina dulkės ir spinduliuotė.',
  ],
  'ground of lava': [
    'Viskas čia išmesta ugnikalnių arba iš jų ištekėjo. Geltoną ir oranžinę spalvą paviršiui suteikia siera, baltą – sušalęs sieros dioksidas. Juodos dėmės yra šviežia lava. Yra ir kalnų, kai kurie dukart aukštesni už Everestą. Tai aukštyn išstumti plutos luitai, nes nauja lava viršuje vis spaudžia senąją plutą žemyn. Kasmet Ijo gauna maždaug centimetrą naujo paviršiaus.',
  ],
  'ground of Titan': [
    'Po migla slypi kraštovaizdis, keistai panašus į mūsiškį. Ten yra upių slėnių, kopų, ežerų ir net orai keičiasi. Tačiau upės iš metano, akmenukai iš ledo, o kopos iš grūdelių, panašių į suodžius. Tamsios juostos prie pusiaujo yra kopų jūros. Šis žemėlapis sudarytas infraraudonojoje šviesoje, vienas jo taškas atitinka 4 km, todėl ežerai ir upės jam per maži.',
  ],
  'ground of asteroid': [
    'Tokiuose mažuose pasauliuose nėra oro ir beveik nėra svorio. Kiekvienas smūgis paliko kraterį, o daug išmestų uolienų niekada nebenukrito. Tai, kas nukrito, guli kaip birios dulkės ir rieduliai. Be vėjo ir vandens niekas jų nedildo, bet smulkūs smūgiai ir karštų dienų bei šaltų naktų kaita pamažu skaldo akmenis.',
  ],

  // --- Matoma nuo žemės ----------------------------------------------------
  building: [
    'Pastatų žemėlapiai dažniausiai daromi iš viršaus. Žmonės arba to išmokyti kompiuteriai apveda kiekvieną stogą lėktuvų ir palydovų nuotraukose. Aukštį pamatuoja lazerio šviesa: lėktuvas siunčia žemyn impulsus ir matuoja, per kiek laiko jie grįžta. Kur niekas nematavo, aukštį tenka spėti, pavyzdžiui, iš aukštų skaičiaus.',
    'Pastatas',
  ],
  ground: [
    'Nuotrauka ir žemės paviršiaus forma matuojamos atskirai. Lėktuvas arba palydovas nufotografuoja, o kompiuteris nuotrauką ištiesina, kad viskas būtų ten, kur ir žemėlapyje. Aukštį parodo radaro arba lazerio šviesa, kuri siunčiama žemyn ir grįžta. Uždėjus vieną ant kito, išeina žemė, kuria galima vaikščioti.',
    'Kartografija',
  ],
  'daytime sky': [
    'Saulės šviesa – visų spalvų mišinys. Oro molekulės mėlyną šviesą išsklaido daug labiau nei raudoną, todėl mėlyna mus pasiekia iš viso dangaus. Kai Saulė žemai, jos šviesa per orą keliauja ilgiau, netenka beveik visos mėlynos, ir lieka oranžinė bei raudona. Tai vadinama Reilėjaus sklaida. Mėnulis oro neturi, todėl jo dangus juodas net dieną.',
    'Reilėjaus sklaida',
  ],
  constellation: [
    'Žmonės nuo seno jungė ryškias žvaigždes į paveikslus, kad jas įsimintų, sektų metų laikus ir rastų kelią. Kiekviena tauta matė savo paveikslus. 1922 metais astronomai susitarė dėl 88 žvaigždynų ir netrukus nubrėžė jų ribas, tad kiekvienas dangaus taškas priklauso lygiai vienam. Žvaigždyno žvaigždės dažniausiai nėra kaimynės: jos tik matomos ta pačia kryptimi iš čia. Pažvelgus nuo kitos žvaigždės, paveikslai iširtų.',
    'Žvaigždynas',
  ],
  path: [
    'Planeta visą laiką krinta į Saulę, bet kartu taip greitai juda į šoną, kad vis prašauna pro šalį. Tai ir yra orbita. 1609 metais Johanas Kepleris parodė, kad ji ne apskritimas, o elipsė, kad Saulė yra šiek tiek į šoną nuo jos vidurio, ir kad priartėjusi planeta skrieja greičiau. Izaokas Niutonas vėliau išsiaiškino kodėl: trauka silpnėja su atstumo kvadratu. Visos planetos skrieja ta pačia kryptimi, nes susidarė viename besisukančiame diske.',
    'Orbita',
  ],

  // --- Žvaigždės -----------------------------------------------------------
  'white dwarf': [
    'Tai liekana žvaigždės, kuri buvo panaši į Saulę ir išseko. Išorinius sluoksnius ji nupūtė, o plikas branduolys susitraukė maždaug iki Žemės dydžio. Jo masė vis dar bent maždaug pusė Saulės masės, todėl šaukštas tokios medžiagos svertų tonas. Energijos joje nebesigamina. Ji tik vėsta, milijardus metų. Taip baigsis ir Saulė.',
    'Baltoji nykštukė',
  ],
  'red dwarf': [
    'Raudonosios nykštukės – dažniausios iš visų žvaigždžių: tokios yra maždaug trys iš keturių. Vis dėlto jos tokios mažos, vėsios ir blausios, kad plika akimi nematyti nė vienos. Vandenilį jos degina taip lėtai, kad švies daug ilgiau, nei iki šiol gyvuoja visata. Daugelis netoli savęs turi uolinių planetų. Daugelis retkarčiais ir smarkiai žybteli, o tai galėtų pakenkti ten gyvenantiems.',
    'Raudonoji nykštukė',
  ],
  supergiant: [
    'Taip ryškiai šviečia tik sunkios žvaigždės, ir už tai jos sumoka: kuro užtenka keliems milijonams, o ne milijardams metų. Gyvenimo pabaigoje sunkiausių žvaigždžių branduolyje vienas po kito susidaro vis sunkesni elementai, iki geležies. Geležis energijos nebeduoda, tad branduolys per sekundę susmunka, ir žvaigždė gali sprogti kaip supernova. Taip po kosmosą pasklinda deguonis, silicis ir kiti elementai. Iš jų sudarytos naujos žvaigždės, planetos ir mes patys.',
    'Supermilžinė',
  ],
  'giant star': [
    'Žvaigždė išsipučia į milžinę, kai jos branduolyje baigiasi vandenilis. Branduolys traukiasi ir kaista, o vandenilis toliau dega jį gaubiančiame sluoksnyje. Dėl to išoriniai sluoksniai išsipučia daugybę kartų, atvėsta ir tampa oranžiniai arba raudoni. Saulei tas pats nutiks maždaug po 5 milijardų metų. Ji praris Merkurijų ir Venerą, o gal ir Žemę.',
    'Raudonoji milžinė',
  ],
  'hot star': [
    'Kuo žvaigždė karštesnė, tuo mėlynesnė jos šviesa. Karštos žvaigždės sunkesnės už Saulę ir turi daugiau kuro, bet jį sudegina kur kas greičiau. Dešimties Saulių masės žvaigždė šviečia tūkstančius kartų ryškiau ir išsenka maždaug per 20–30 milijonų metų. Todėl karščiausios mėlynos žvaigždės visada jaunos. Tokių žvaigždžių nedaug, bet tarp ryškiausiųjų nakties danguje jų gausu, nes jas matyti iš labai toli.',
    'Pagrindinė seka',
  ],
  'orange dwarf': [
    'Oranžinės nykštukės yra šiek tiek mažesnės, vėsesnės ir blausesnės už Saulę. Vandenilį jos tolygiai degina dešimtis milijardų metų, ilgiau nei gali Saulė. Jos ir žybčioja mažiau nei raudonosios nykštukės. Todėl prie jų verta ieškoti gyvybės: tokia planeta turėtų daug laiko ir ramią žvaigždę.',
    'Pagrindinė seka',
  ],
  'star like the Sun': [
    'Ši žvaigždė labai panaši į Saulę. Jos branduolyje vandenilis virsta heliu, ir todėl ji milijardus metų šviečia tolygiai. Tokia žvaigždė kaip Saulė iš viso gyvena apie 10 milijardų metų. Tokių yra mažiau nei viena iš dešimties. Daugelis jų turi planetų. Ar kuri nors iš jų panaši į Žemę – vienas didžiausių astronomijos klausimų.',
    'Žvaigždė',
  ],
  'imagined star': [
    'Kitų galaktikų žvaigždes net geriausiais teleskopais galima atskirti tik pačiose artimiausiose. Iš visų kitų matome bendrą visų jų žvaigždžių šviesą. Jos spalva parodo, kokio maždaug amžiaus tos žvaigždės, o spektras – kaip greitai jos juda. Todėl čia žvaigždės išbarstytos atsitiktinai, tokia forma, kokią paprastai turi tokia galaktika.',
    'Galaktika',
  ],

  // --- Kitų žvaigždžių planetos ---------------------------------------------
  'rocky planet': [
    'Uolinės planetos mažos, todėl jas sunku rasti. Planeta, ne daugiau kaip maždaug pusantro karto platesnė už Žemę, yra daugiausia uolienos ir geležis, nes ji per maža, kad išlaikytų daug lengvų dujų. Ar joje galėtų būti skysto vandens, priklauso nuo gaunamos šviesos ir nuo oro. Apie daugumą dar niekas nežino, ar jos oro apskritai turi. Jo žvaigždžių šviesoje ieško Džeimso Vebo kosminis teleskopas.',
    'Egzoplaneta',
  ],
  'cloudy planet': [
    'Planetų, kurių dydis tarp Žemės ir Neptūno, prie kitų žvaigždžių randama itin dažnai, o Saulė nė vienos tokios neturi. Tikriausiai jos turi uolienų, o gal ir ledo, branduolį, kurį gaubia storas vandenilio, helio arba garų sluoksnis. Jei planeta per arti, žvaigždė gali tas dujas nupūsti. Tada gali likti tik plikas uolienų rutulys.',
    'Egzoplaneta',
  ],
  'giant planet': [
    'Planetos milžinės – daugiausia vandenilis ir helis, gaubiantys tankesnį branduolį. Jos turi augti greitai, nes dujų diskas aplink jauną žvaigždę išnyksta po kelių milijonų metų. Stipri jų trauka priverčia žvaigždę svyruoti, ir tai vienas iš būdų jas rasti. Ji taip pat stumdo mažesnes planetas, todėl nuo milžinių priklauso, kas skrieja aplink tą žvaigždę.',
    'Egzoplaneta',
  ],
  'hot Jupiter': [
    'Taip arti žvaigždės esanti milžinė vadinama karštuoju Jupiteriu. Ji apskrieja žvaigždę per kelias dienas ir tikriausiai visada į ją atsukusi tą pačią pusę. Taip arti jai užaugti būtų trūkę medžiagos, tad veikiausiai ji susidarė toliau ir atkeliavo. Tokia buvo ir pirmoji planeta, rasta prie panašios į Saulę žvaigždės, – 51 Pegasi b. Mišelis Majoras ir Didjė Kelo ją atrado 1995 metais, o 2019 metais už tai gavo Nobelio premiją.',
    'Karštasis Jupiteris',
  ],
  'path of a far planet': [
    'Dauguma tokių kelių apskaičiuoti, o ne pamatyti. Žvaigždė, kuri vis pritemsta arba susvyruoja, parodo, per kiek laiko planeta ją apskrieja. Iš žvaigždės šviesos matyti, kokia ji sunki. Iš šių dviejų dalykų pagal dėsnį, kurį Johanas Kepleris atrado 1618 metais, išeina, kaip toli turi būti planeta. Daugelis žinomų planetų prie savo žvaigždės arčiau nei Merkurijus prie Saulės, nes tokias rasti lengviausia.',
    'Orbita',
  ],

  // --- Galaktikos ----------------------------------------------------------
  'milky way': [
    'Paukščių Takas – plokščias besisukantis diskas, kuriame per šimtą milijardų žvaigždžių, o tarp jų dujos ir dulkės. Saulė jį apskrieja maždaug per 230 milijonų metų. Viduryje tūno juodoji skylė, sunki kaip keturi milijonai Saulių. Vijos – ne pastovūs žvaigždžių būriai, o veikiau eismo spūstys: žvaigždės ir dujos ten susigrūda ir juda toliau, o naujos žvaigždės įsižiebia. Į diską žiūrime iš vidaus, todėl matome jį kaip juostą nakties danguje.',
    'Paukščių Takas',
  ],
  galaxy: [
    'Galaktika – didžiulė žvaigždžių, dujų, dulkių ir tamsiosios medžiagos šeima, kurią laiko trauka. Mažoje yra keli milijonai žvaigždžių, didelėje – šimtai milijardų. Žvaigždės juda taip greitai, kad išlakstytų, jei nebūtų nieko daugiau, tik tai, ką matome. Taigi didžiausia masės dalis turi būti kažkas, kas nešviečia, – tamsioji medžiaga. Galaktikos šviesa keliavo taip ilgai, kad matome ją tokią, kokia ji buvo tolimoje praeityje.',
    'Galaktika',
  ],
  'round galaxy': [
    'Ši galaktika spiralinių vijų neturi. Apvalios kaip kamuolys ar kiaušinis galaktikos vadinamos elipsinėmis. Jų žvaigždės laksto į visas puses, tarsi bitės spiečiuje. Didžiosios užaugo prarydamos kitas, ir tai sujaukė jų žvaigždžių kelius. Galaktikose be vijų liko mažai šaltų dujų naujoms žvaigždėms, todėl dauguma žvaigždžių jose senos ir gelsvos. Pačios didžiausios galaktikos yra būtent tokios.',
    'Elipsinė galaktika',
  ],
  'spiral galaxy': [
    'Dauguma didelių galaktikų, turinčių diską, turi ir spiralines vijas. Vijoje dujos susispaudžia, todėl joje gimsta naujos žvaigždės. Karščiausios iš jų yra mėlynos ir gyvena vos kelis milijonus metų, tad nušviečia viją ir sudega nespėjusios nuo jos nutolti. Senesnės, geltonos žvaigždės daugiausia yra viduryje. Vienas apsisukimas trunka kelis šimtus milijonų metų. Tokia galaktika yra ir Paukščių Takas.',
    'Spiralinė galaktika',
  ],
  'small galaxy': [
    'Mažų galaktikų yra daugiausia, tik jos blausios ir lengva jas pražiūrėti. Jose nuo kelių tūkstančių iki kelių milijardų žvaigždžių, o aiškią formą jos turi retai. Daugelis skrieja aplink didesnę galaktiką, kuri jas pamažu išdrasko ir galiausiai praryja. Paukščių Takas jau yra prarijęs kelias ir dabar ryja kitas. Mažose galaktikose tamsiosios medžiagos dalis ypač didelė, todėl jose gera ją tyrinėti.',
    'Galaktika',
  ],
  'red galaxy': [
    'Kai galaktikoje baigiasi šaltos dujos, naujų žvaigždžių nebeatsiranda. Mėlynosios sudega pirmos, nes kurą eikvoja greitai, o oranžinės ir raudonos lieka. Taip parausta visa galaktika. Kas atima dujas, dar tiriama. Viduryje esanti milžiniška juodoji skylė gali jas išpūsti arba neleisti joms atvėsti. Tokių galaktikų ieškoma todėl, kad jos parodo, kur kosmose susitelkę daug medžiagos.',
    'Elipsinė galaktika',
  ],
  'busy galaxy': [
    'Šioje galaktikoje dideli dujų debesys traukiasi į naujas žvaigždes. Karščiausios iš jų priverčia aplinkines dujas švytėti keliomis tiksliomis spalvomis, pavyzdžiui, deguonies. Dangaus apžvalgos ieško šių spalvų ir žiūri, kiek jos pasislinkusios į raudoną pusę, o tai parodo atstumą. Maždaug prieš 10 milijardų metų visatoje žvaigždės gimdavo kokius dešimt kartų sparčiau nei dabar, ir tokių galaktikų buvo pilna.',
    'Galaktika',
  ],
  quasar: [
    'Beveik kiekvienos didelės galaktikos viduryje tūno juodoji skylė, sunki kaip milijonai ar milijardai Saulių. Kai link jos krinta daug dujų, jos sukasi disku ir taip įkaista, kad nustelbia visas galaktikos žvaigždes. Tai ir yra kvazaras. Pati juodoji skylė lieka tamsi. Kvazarus matyti beveik iš visos visatos, ir jų šviesa parodo, kokia ji buvo prieš milijardus metų.',
    'Kvazaras',
  ],
  cluster: [
    'Spiečiai – didžiausi dariniai, kuriuos laiko trauka. Jų galaktikos laksto maždaug tūkstančio kilometrų per sekundę greičiu ir pabėgtų, jei būtų tik tiek medžiagos, kiek matome. Taip Fricas Cvikis 1933 metais pirmą kartą užčiuopė tamsiąją medžiagą. Tarp galaktikų tvyro retos, dešimčių milijonų laipsnių dujos, kurios sveria daugiau nei visos jų žvaigždės. Spiečiai yra ten, kur susieina didžiojo galaktikų tinklo gijos.',
    'Galaktikų spiečius',
  ],
  group: [
    'Daug galaktikų gyvena tokiomis nedidelėmis grupėmis, ir mes taip pat. Mūsiškė vadinama Vietine grupe: tai Paukščių Takas, Andromedos galaktika ir būrys mažų galaktikų. Grupės galaktikos lėtai skrieja viena aplink kitą, ir per milijardus metų kai kurios susitinka ir susilieja. Visata plečiasi, bet ne čia, nes grupės viduje trauka stipresnė.',
    'Vietinė galaktikų grupė',
  ],
  'oldest light': [
    'Pradžioje visata buvo tokia karšta, kad atomai negalėjo laikytis, o šviesa toli nenukeliaudavo per laisvų elektronų rūką. Po 380 000 metų ji atvėso maždaug iki 3 000 laipsnių, susidarė atomai, ir šviesa išsilaisvino. Nuo tada erdvė išsitempė apie 1 100 kartų, o kartu ir tos šviesos bangos – iki mikrobangų. Dėmės skiriasi vos maždaug viena šimtatūkstantąja dalimi. Iš šiek tiek tankesnių vietų išaugo šių dienų galaktikos. Arnas Penzijas ir Robertas Vilsonas šią šviesą aptiko atsitiktinai XX a. septintajame dešimtmetyje.',
    'Reliktinis spinduliavimas',
  ],

  // --- Sodyba ir daiktai joje ----------------------------------------------
  homestead: [
    'Lietuvos sodyba kadaise buvo atskiras mažas pasaulis. Aplink kiemą stovėjo mediniai pastatai, ir kiekvienas turėjo savo paskirtį: gyvenamasis namas, klėtis, kluonas, tvartas, dažnai ir pirtis. Šalia būdavo daržas, vaismedžiai ir šulinys. Senos sodybos iš visų Lietuvos kraštų surinktos muziejuje po atviru dangumi Rumšiškėse, netoli Kauno.',
    'Sodyba',
  ],
  'thing salt': [
    'Natrio atomas atiduoda vieną elektroną chloro atomui. Tada vienas lieka teigiamas, kitas neigiamas, ir jie traukia vienas kitą iš visų pusių. Geriausiai juos sudėti galima į kubelių gardelę, todėl ir tikros druskos kruopelės dažnai yra maži kubeliai. Vanduo atomus atskiria, ir druska ištirpsta. Jos reikia ir mūsų kūnui: nervai signalus siunčia natriu.',
    'Valgomoji druska',
  ],
  'thing sand': [
    'Smėlis – tai, kas lieka suirus uolienoms. Lietus, šaltis ir upės jas ardo, o minkštesni mineralai virsta moliu. Kvarcas kietas ir beveik netirpsta, tad išlieka ir atsiduria paplūdimiuose bei kopose. Kiekvieną jo silicio atomą laiko keturi deguonies atomai, sudarantys tinklą be silpnų vietų. Iš smėlio daromas stiklas ir betonas, ir jo kasmet sunaudojama daugiau nei beveik bet ko kito.',
    'Smėlis',
  ],
  'thing iron': [
    'Metale tolimiausi elektronai nepriklauso jokiam vienam atomui. Jie laisvai juda po visą gabalą ir jį laiko, todėl geležis praleidžia elektrą ir lenkiasi nelūždama. Truputis anglies ją paverčia plienu, kuris daug tvirtesnis. Nuo oro ir vandens kartu geležis rūdija, o vartų dažai juos sulaiko. Geležiniais įrankiais žmonės galėjo iškirsti miškus ir arti sunkią žemę, todėl jos vardu pavadintas visas amžius.',
    'Geležis',
  ],
  'thing rock': [
    'Granitas kadaise buvo išsilydžiusi uoliena giliai Žemės plutoje. Ji vėso taip lėtai, kad kristalai spėjo užaugti ir juos galima matyti. Iš tokių uolienų daugiausia sudaryti žemynai. Granito riedulių pilna visoje Lietuvoje, nors po ja glūdintis granitas niekur neišnyra į paviršių. Per ledynmečius juos iš Skandinavijos atnešė ledynai ir tirpdami paliko daugiau nei prieš 10 000 metų.',
    'Granitas',
  ],
  'thing glass': [
    'Stiklas – išlydytas smėlis, kuris atvėso per greitai, kad virstų kristalu. Jo atomai liko netvarkingi kaip skystyje, tik nejuda iš vietos. Pro stiklą matome todėl, kad jo elektronai negali sugerti matomos šviesos energijos, ir todėl, kad jame nėra kristalų ribų, kurios ją sklaidytų. Kai kurie seni langų stiklai apačioje storesni, bet ne todėl, kad stiklas teka. Tokie nelygūs jie buvo pagaminti.',
    'Stiklas',
  ],
  'thing concrete': [
    'Cementas – tai maždaug 1 450 °C karštyje išdegtos ir į miltelius sumaltos klintys ir molis. Užpylus vandens jis ne džiūsta, o reaguoja: aplink akmenukus ir smėlį auga nauji kristalai ir savotiški klijai, kurie viską sukabina. Tai trunka ilgai, todėl senstantis betonas kietėja. Daugiau už jį žmonės sunaudoja tik vandens. Gaminant cementą išsiskiria apie 7–8 % viso mūsų išmetamo anglies dioksido.',
    'Betonas',
  ],
  'thing leaf': [
    'Lapas iš šviesos gamina maistą. Chlorofilas pagauna šviesą, ir jos energija suskaldo vandenį. Deguonis išeina į orą, o vandenilis padeda anglies dioksidą paversti cukrumi. Oras patenka pro mažytes žioteles, pro kurias išgaruoja ir vanduo. Lapas žalias todėl, kad chlorofilas ima daugiausia raudoną ir mėlyną šviesą, o žalią palieka. Iš čia beveik visas mūsų maistas ir deguonis, kuriuo kvėpuojame.',
    'Fotosintezė',
  ],
  'thing grass': [
    'Žolės lapas auga nuo pagrindo, o ne nuo viršūnės. Todėl jam nekenkia nei ganymas, nei pjovimas. Standus jis dėl celiuliozės – ilgų cukraus grandinių, kurios guli greta ir laikosi viena kitos. Mes jos suvirškinti negalime. Karvės gali, nes joms padeda skrandžio mikrobai. Kviečiai, ryžiai ir kukurūzai taip pat yra žolės, ir jos maitina didelę pasaulio dalį.',
    'Migliniai',
  ],
  'thing petal': [
    'Žiedlapis – ženklas vabzdžiams. Spalvą jam suteikia ląstelių sultyse esantis pigmentas, kuris dalį šviesos sugeria, o kitą atspindi. Tas pats pigmentas gali būti raudonas, violetinis ar mėlynas – tai priklauso nuo sulčių rūgštumo. Kūgio formos ląstelės spalvą sodrina, o bitei yra už ko įsikibti. Daugelis žiedų turi ir ultravioletinių raštų, kuriuos bitės mato, o mes ne.',
    'Vainiklapis',
  ],
  'thing hair': [
    'Matomas plaukas yra negyvas. Jis auga tik nuo šaknies, odoje, maždaug po centimetrą per mėnesį. Ten jo ląstelės prisipildo keratino – baltymo, susukto į virves, – ir žūva. Virves tarpusavyje riša sieros atomų jungtys. Darant ilgalaikį sušukavimą jos atveriamos ir vėl užveriamos kitokios formos plauke. Spalvą plaukui suteikia melanino grūdeliai. Kai šaknis jo nebegamina, plaukas auga žilas.',
    'Plaukas',
  ],
  'thing blood': [
    'Raudonieji kraujo kūneliai neša deguonį iš plaučių į visas kūno vietas. Tai plokšti diskai su įdubimu iš abiejų pusių, kurie susilenkia, kad pralįstų pro siauriausias kraujagysles. Žinduolių raudonieji kūneliai branduolį išmeta, tad lieka daugiau vietos hemoglobinui. Kiekvienas gyvena apie 120 dienų, ir kas sekundę kūnas pagamina apie du milijonus naujų. Hemoglobino geležis laiko deguonį ir suteikia kraujui spalvą.',
    'Raudonasis kraujo kūnelis',
  ],
  'thing white': [
    'Baltieji kraujo kūneliai gina kūną. T ląstelė apčiupinėja kitas ląsteles ir ieško viruso dalelių ar kitų bėdos ženklų. Kiekviena T ląstelė atpažįsta tik kelias formas, bet skirtingų ląstelių yra daugybė milijonų. Vienos sunaikina sergančias ląsteles, kitos kviečia pagalbą. Po infekcijos kelios jų lieka metų metus ir ją prisimena. Šia atmintimi remiasi skiepai: jie parodo kūnui, ko ieškoti, be pačios ligos.',
    'T limfocitai',
  ],
  'thing brain': [
    'Nervinės ląstelės savo ataugomis siunčia elektrinius signalus, o kitai ląstelei juos perduoda signalinėmis medžiagomis. Kiekviena sujungta su tūkstančiais kitų. Nė viena atskirai nieko nežino: tai, ką matome, jaučiame ir prisimename, slypi tame, kurios ląstelės sujungtos ir kaip stipriai. Kai mokomės, tos jungtys keičiasi. Skirtingos smegenų dalys atlieka skirtingus darbus: mato, kalba, judina kūną. Kaip iš viso to gimsta mintis, tebėra vienas didžiųjų neatsakytų klausimų.',
    'Smegenys',
  ],
  'thing heart': [
    'Širdis – tai du siurbliai viename. Dešinė pusė varo kraują per plaučius, kur jis pasiima deguonies, o kairė – per visą kitą kūną. Keturi vožtuvai žiūri, kad kraujas tekėtų tik viena kryptimi, ir būtent jų užsidarymą girdi gydytojas. Ritmą elektros impulsu nustato mažas ląstelių lopinėlis. Tada kiekvienoje raumens ląstelėje vyksta tas pats: miozino siūlai traukia aktino siūlus, ir ląstelė sutrumpėja.',
    'Širdis',
  ],
  'thing lung': [
    'Kiekvienai kūno ląstelei reikia deguonies, o anglies dioksido ji turi atsikratyti. Plaučiuose kraujas vieną iškeičia į kitą. Raumenų kvėpuoti plaučiai neturi: krūtinės ląstą išplečia diafragma ir šonkauliai, o oras įteka pats. Jis eina vis išsišakojančiais vamzdeliais ir pasiekia milijonus mažyčių pūslelių, kurių sienelės tokios plonos, kad dujos tiesiog prasiskverbia. Kelią švarų laiko gleivės ir plakančios blakstienėlės.',
    'Plaučiai',
  ],
  'thing kidney': [
    'Inkstai rūpinasi, kad kraujas būtų toks, koks turi būti. Maždaug milijone mažyčių filtrų kraujo spaudimas išstumia vandenį su viskuo, kas smulkaus jame ištirpę. Kraujo ląstelės ir baltymai lieka. Tada skystis teka ilgais plonais kanalėliais, kurie susigrąžina tai, ko kūnui dar reikia: beveik visą vandenį, cukrų ir druską. Kas lieka, yra šlapimas. Jei neveikia abu inkstai, kraują turi valyti aparatas arba kito žmogaus inkstas.',
    'Inkstas',
  ],
  'thing apple': [
    'Puvimas – tai kažkieno kito puota. Nuskintas obuolys tebėra gyvas: jo ląstelės kvėpuoja, naudoja cukrų ir pamažu sensta. Daugumos svečių neįleidžia odelė. Bet pro sumušimą, skylutę ar atvirą sėklalizdžio galą patenka pelėsio sporų. Pelėsis fermentais ardo ląstelių sieneles ir geria, kas išteka. Paskui atsiranda mielės, kurios cukrų verčia alkoholiu, ir bakterijos, kurios alkoholį verčia actu. Likusį suėda sliekai ir vabzdžiai, ir tai, kas buvo obuolys, tampa maistu kitam medžiui.',
    'Pelėsis',
  ],
  'thing barrel': [
    'Vanduo keistesnis, nei atrodo. Jo molekulės prie deguonies šiek tiek neigiamos, o prie vandenilio šiek tiek teigiamos, todėl kimba viena prie kitos. Dėl to vanduo susitraukia į lašus, kyla augalais aukštyn ir užverda tik gavęs daug šilumos. Ledas už vandenį lengvesnis, todėl ežerai užšąla nuo viršaus, o žuvys po ledu gyvena toliau. Lietaus vanduo statinėje ilgai nebūna tuščias: vėjas ir dulkės netrukus atneša dumblių ir bakterijų.',
    'Vanduo',
  ],
  'thing fence': [
    'Mediena – daugiausia negyvos ląstelės: ilgi vamzdeliai, kuriais vanduo kadaise kilo medžiu aukštyn ir kurie laikė jį stačią. Jų sienelės veikia kaip gelžbetonis: celiuliozės gijos atlaiko tempimą, o tarp jų esantis ligninas – spaudimą. Pavasarį pušis augina plačius vamzdelius, vasaros pabaigoje siaurus, ir taip kasmet susidaro po rievę. Sunkūs metai palieka ploną rievę. Lyginant rieves galima nustatyti, kada nukirstas medis senam rąstui.',
    'Mediena',
  ],
  'thing heap': [
    'Komposte bakterijos ir grybai minta augalų liekanomis ir iškvepia anglies dioksidą. Jie taip smarkiai dirba, kad geros krūvos viduje gali būti 60 °C, ir tai sunaikina daug piktžolių sėklų ir mikrobų. Lieka tamsus humusas, kuris naujiems augalams sulaiko vandenį ir maistą. Kiekvienoje bakterijoje pilna ribosomų. Jos skaito genuose įrašytą planą ir pagal jį dalis po dalies stato baltymus. Jų turi viskas, kas gyva, ir jūs taip pat.',
    'Kompostas',
  ],
  'thing panel': [
    'Saulės elementas šviesą tiesiogiai paverčia elektra. Į jo silicį įmaišyta kito elemento pėdsakų. Vienoje pusėje tai elementas, kuris atneša po vieną elektroną per daug, kitoje – toks, kuriam vieno trūksta. Kur abi pusės susitinka, susidaro elektrinis laukas. Šviesa išmuša elektronus, laukas juos stumia į vieną pusę, ir teka srovė. Įprastos plokštės elektra paverčia maždaug penktadalį šviesos. Likusi dalis daugiausia virsta šiluma.',
    'Saulės baterija',
  ],

  // --- Atomai --------------------------------------------------------------
  'atom H': [
    'Lengviausias ir dažniausias atomas: vandenilis sudaro maždaug tris ketvirtadalius visos įprastos medžiagos. Dauguma jo branduolių tokie pat seni kaip visata – jie susidarė pirmosiomis jos akimirkomis. Žvaigždės šviečia versdamos jį heliu. Žemėje jo daugiausia vandenyje ir gyvuose organizmuose. Jis turi vienintelį elektroną, kuriuo paprastai dalijasi su kaimynu.',
    'Vandenilis',
  ],
  'atom C': [
    'Anglis gali jungtis su keturiais kaimynais iš karto, taip pat ir su kitais anglies atomais. Todėl ji sudaro grandines, žiedus ir tinklus be galo, ir visa mums žinoma gyvybė sudaryta jos pagrindu. Gryna anglis yra minkštas grafitas arba kietas deimantas – tai priklauso tik nuo to, kaip sujungti atomai. Ji susidaro senose žvaigždėse iš trijų helio branduolių. Augalai ją ima iš oro kaip anglies dioksidą, o mes gauname iš augalų.',
    'Anglis',
  ],
  'atom N': [
    'Azotas sudaro beveik keturis penktadalius oro. Jo atomai laikosi poromis, labai tvirtai susikibę. Gyviesiems organizmams jo reikia baltymams ir DNR, bet tas poras gali perskirti tik kai kurie mikrobai ir žaibas. Jau maždaug šimtą metų tai daro ir gamyklos, gaminančios trąšas. Maždaug pusė visų žmonių maitinasi tuo, kas su jomis užauginta.',
    'Azotas',
  ],
  'atom O': [
    'Deguonis atima elektronus beveik iš visko. Tai bendra degimui, rūdijimui ir kvėpavimui, ir visais trimis atvejais išsiskiria energija. Deguonis sudaro penktadalį oro, bet tik todėl, kad jį nuolat gamina augalai ir dumbliai. Maždaug pirmuosius du milijardus Žemės metų jo beveik nebuvo. Tai ir dažniausias Žemės plutos elementas, tik ten jis surištas uolienose.',
    'Deguonis',
  ],
  'atom Na': [
    'Grynas natris – minkštas sidabriškas metalas, kuris su vandeniu reaguoja taip smarkiai, kad gali užsidegti. Tolimiausiame sluoksnyje jis turi vieną elektroną ir lengvai jį atiduoda. Tai, kas lieka, yra ramu ir tirpsta vandenyje. Upės milijardus metų plovė jį iš uolienų, ir tai viena iš priežasčių, kodėl jūra sūri. Nervai siunčia signalus įleisdami natrį į savo ląsteles. Jis nudažo geltonai ir daugelio senų gatvės žibintų šviesą.',
    'Natris',
  ],
  'atom Mg': [
    'Lengvas metalas, degantis akinančia balta liepsna. Augaluose po vieną jo atomą yra kiekvienos chlorofilo molekulės viduryje, tad be jo nebūtų žalių lapų. Jo reikia ir mums: šimtai mūsų fermentų veikia tik su magniu. Jis susidaro sunkiose žvaigždėse ir pasklinda po kosmosą joms sprogus.',
    'Magnis',
  ],
  'atom Al': [
    'Aliuminis – dažniausias metalas Žemės plutoje, bet kadaise buvo brangesnis už auksą, nes labai tvirtai laikosi deguonies. Nuo 1886 metų jį išskiria elektros srovė, ir jis atpigo. Oras jo neėda, nes jis apsitraukia plona ir sandaria oksido plėvele. Uolienose jis dažnai užima silicio vietą. Perlydyti seną aliuminį reikia tik maždaug dvidešimtosios dalies energijos, kurios prireikia naujam.',
    'Aliuminis',
  ],
  'atom Si': [
    'Po deguonies silicis yra dažniausias Žemės plutos elementas. Dauguma uolienų, smėlis ir molis sudaryti iš grupių, kuriose vienas silicio atomas ir keturi deguonies. Grynas silicis elektrą praleidžia menkai, bet kitų elementų pėdsakai tai labai pakeičia. Todėl iš jo galima padaryti mažyčius jungiklius, milijardus viename luste. Tuo remiasi ir kompiuteriai, ir saulės elementai.',
    'Silicis',
  ],
  'atom P': [
    'Fosforo yra kiekvienoje gyvoje ląstelėje. Jis sujungia DNR raides į grandinę ir yra molekulėje, kuri po ląstelę nešioja energiją. Jo pilna kauluose ir dantyse. 1669 metais alchemikas Henigas Brandas, ieškodamas būdo pagaminti aukso, rado jį šlapime ir pamatė, kad jis šviečia tamsoje. Laukams jo reikia kaip trąšų, o daug jo žemėje turi tik kelios šalys.',
    'Fosforas',
  ],
  'atom S': [
    'Sierą žmonės pažįsta nuo seno – tai geltoni kristalai prie ugnikalnių. Gyvuose organizmuose jos turi dvi iš dvidešimties baltymų sudedamųjų dalių. Sieros atomų poros sutvirtina baltymų formą, todėl plaukai ir ragai tokie tvirti. Dėl sieros kvepia svogūnai ir česnakai, dvokia supuvę kiaušiniai. Padangoje ji sujungia ilgas gumos molekules, kad guma būtų tampri ir nelipni.',
    'Siera',
  ],
  'atom Cl': [
    'Grynas chloras – nuodingos gelsvai žalios dujos, atimančios elektroną beveik iš visko. Gavęs elektroną jis nurimsta ir tampa chloridu, kaip druskoje. Jo pilna mūsų kraujyje ir skrandžio rūgštyje. Truputis chloro geriamajame vandenyje sunaikina mikrobus, ir nuo XX a. pradžios tai išgelbėjo labai daug gyvybių. Daugiau nei pusę PVC plastiko svorio sudaro chloras.',
    'Chloras',
  ],
  'atom K': [
    'Minkštas metalas, su vandeniu reaguojantis dar smarkiau nei natris. Gyvuose organizmuose juodu – porininkai: ląstelės kalį laiko viduje, natrį išorėje, o nervai siunčia signalus leisdami jiems apsikeisti vietomis. Augalams kalio reikia daug, todėl jo dedama į daugumą trąšų. Mažytė viso kalio dalis yra radioaktyvi. Jos skilimas padeda išlaikyti karštas Žemės gelmes, o bananus ir mus pačius padaro vos vos radioaktyvius.',
    'Kalis',
  ],
  'atom Ca': [
    'Kalcis viską daro kietą: kaulus, dantis, kriaukles, klintis ir cementą. Jūrų gyviai ima jį iš vandens savo kriauklėms, ir per milijonus metų iš jų susikaupė ištisi klinčių kalnai. Mūsų kūne jis yra ir signalas. Kai į raumens ląstelę įleidžiama truputis kalcio, raumuo susitraukia. Taip nutinka su kiekvienu širdies dūžiu.',
    'Kalcis',
  ],
  'atom Mn': [
    'Manganas gali vieną po kito atiduoti kelis elektronus ir vėl juos susigrąžinti. Tuo naudojasi augalai: keturi mangano atomai kartu žingsnis po žingsnio sukaupia tai, ko reikia vandeniui suskaldyti. Taip atsirado beveik visas ore esantis deguonis. Daugiausia mangano žmonės deda į plieną, kad jis būtų tvirtas, dalį – į baterijas. Truputį jo reikia ir mūsų kūnui.',
    'Manganas',
  ],
  'atom Fe': [
    'Geležies branduolys – vienas tvirčiausiai surištų iš visų, todėl jungdama geležį žvaigždė nieko nelaimi. Kai sunkios žvaigždės branduolys virsta geležimi, jis susmunka, ir žvaigždė sprogsta. Iš sprogusių žvaigždžių atkeliavo didelė dalis kosmose esančios geležies. Žemės branduolys – daugiausia geležis, ir jis kuria magnetinį lauką, kuris pasuka kompaso rodyklę. Mūsų kraujyje geležis neša deguonį.',
    'Geležis',
  ],
  nucleus: [
    '1911 metais Ernestas Rezerfordas suprato, kad atomai turi turėti branduolį. Jo padėjėjai šaudė dalelėmis į ploną aukso foliją, ir kelios jų atšoko atgal. Vadinasi, beveik visa masė turėjo būti viename mažyčiame taške. Jei atomas būtų futbolo aikštės dydžio, jo branduolys būtų kaip smėlio grūdelis viduryje. Branduolio protonai vienas kitą stumia, bet juos laiko stiprioji sąveika, kuri siekia tik tiek toli.',
    'Atomo branduolys',
  ],
  proton: [
    'Protonų skaičius atome nulemia, koks tai elementas. Trys protono kvarkai sudaro tik apie 1 % jo masės. Beveik visa kita – energija: jų judėjimo ir juos laikančių gliuonų. Pagal Einšteino formulę E = mc² energija taip pat turi masę. Taigi didžioji jūsų svorio dalis iš tikrųjų yra energija. Niekas niekada nematė suyrančio protono, nors jau kelis dešimtmečius dėl to stebimos milžiniškos vandens talpyklos.',
    'Protonas',
  ],
  neutron: [
    'Neutroną 1932 metais atrado Džeimsas Čadvikas. Krūvio jis neturi, todėl joks branduolys jo neatstumia ir jis gali patekti vidun. Tuo remiasi branduolinė energetika. Branduolyje neutronai padeda išlaikyti protonus kartu. Vienas pats neutronas išgyvena apie 15 minučių, paskui virsta protonu, elektronu ir antineutrinu. Susmukus sunkiai žvaigždei gali likti vos maždaug 20 km pločio neutronų kamuolys – neutroninė žvaigždė.',
    'Neutronas',
  ],
  'up quark': [
    'Apie kvarkus 1964 metais pagalvojo Maris Gelmanas ir Džordžas Cveigas, norėdami įvesti tvarką tarp daugybės atrastų dalelių. Po kelerių metų į protonus šaudomi elektronai atšoko nuo kažko mažo jų viduje. Kylantysis kvarkas lengviausias iš šešių rūšių. Kartu su krintančiaisiais kvarkais ir elektronais jis sudaro visus atomus. Kitos keturios rūšys sunkesnės ir beveik iškart suyra.',
    'Kylantysis kvarkas',
  ],
  'down quark': [
    'Krintantysis kvarkas šiek tiek sunkesnis už kylantįjį. Todėl neutronas, turintis du tokius, šiek tiek sunkesnis už protoną. Nuo šio mažo skirtumo daug kas priklauso. Jei būtų atvirkščiai, protonai suirtų, ir nebūtų nei vandenilio, nei vandens, nei tokių žvaigždžių kaip Saulė. Krintantysis kvarkas gali virsti kylančiuoju – būtent tai įvyksta, kai neutronas virsta protonu.',
    'Krintantysis kvarkas',
  ],
  electron: [
    'Elektroną 1897 metais atrado Dž. Dž. Tomsonas. Tai buvo pirmoji žinoma dalelė, mažesnė už atomą. Visa chemija yra apie tai, kaip atomai elektronais dalijasi, juos atiduoda ir paima. Judantys elektronai yra elektros srovė, o nukritę į žemesnį lygmenį atome jie išspinduliuoja šviesą. Elektronas maždaug 1 800 kartų lengvesnis už protoną. Atome jis pasklidęs kaip banga ir vienoje vietoje atsiranda tik tada, kai jį matuojame.',
    'Elektronas',
  ],

  ...LANDMARKS,
};
