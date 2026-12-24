# Data sources and licences

The code and the data have separate terms. Anyone who copies the app must keep these credits. The top right corner of the page credits whatever is in view, and *All credits* there lists everything. That list is in `apps/web/src/credits.ts`, and a test checks it against this file.

## Used now

| Data | Where it appears | Licence | Credit | How it is used |
|---|---|---|---|---|
| [Actueel_orthoHR aerial photos](https://www.beeldmateriaal.nl/), served by PDOK | Ground and roofs in the Netherlands, map levels 12 to 21 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | © Beeldmateriaal.nl | Loaded from PDOK as you look around |
| [ORT10LT orthophoto](https://www.geoportal.lt/) | Ground and roofs in Lithuania, map levels 12 to 18 | [CC BY 4.0](https://www.geoportal.lt/geoportal/atviri-duomenys) | Nacionalinė žemės tarnyba, © geoportal.lt | Loaded from geoportal.lt; tiles are cut and joined to fit our grid. For the landmarks, also used to measure which way some face and how long their shadows are |
| [EOxCloudless 2016](https://cloudless.eox.at), layer `s2cloudless_3857` | Everywhere else | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as stated for this layer in the [service listing](https://tiles.maps.eox.at/wmts/1.0.0/WMTSCapabilities.xml) | EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016) | Loaded from EOX. Later years are non-commercial, so they are not used |
| [USGS National Map imagery](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer) | Ground and roofs in the United States without Alaska and Hawaii, map levels 12 to 16 | Public domain | USDA, USGS The National Map: Orthoimagery | Loaded from USGS as you look around |
| [BD ORTHO](https://www.data.gouv.fr/datasets/bd-ortho-r) | Ground and roofs in France, map levels 12 to 19 | [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/) | © IGN | Loaded from the Géoplateforme of IGN |
| [SWISSIMAGE](https://www.swisstopo.admin.ch/en/terms-of-use-free-geodata-and-geoservices) | Ground and roofs in Switzerland, map levels 12 to 20 | Free to use, with credit | © swisstopo | Loaded from swisstopo |
| [basemap.at orthophoto](https://basemap.at/en/) | Ground and roofs in Austria, map levels 12 to 19 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | basemap.at | Loaded from basemap.at |
| [PNOA](https://www.ign.es/wmts/pnoa-ma?request=GetCapabilities&service=WMTS) | Ground and roofs in Spain, map levels 12 to 19 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | PNOA CC BY 4.0 scne.es | Loaded from IGN España |
| [Ortofoto of Czechia](https://geoportal.cuzk.cz/) | Ground and roofs in Czechia, map levels 12 to 20 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | © ČÚZK | Loaded from ČÚZK |
| [GSI seamless photos](https://maps.gsi.go.jp/development/ichiran.html) | Ground and roofs in Japan, map levels 14 to 18 | [Public Data License 1.0](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0) | Geospatial Information Authority of Japan, GRUS images © Axelspace | Loaded from GSI |
| [DOP orthophotos of Bavaria](https://geodaten.bayern.de/opengeodata/) | Ground and roofs in Bavaria, map levels 12 to 19 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Bayerische Vermessungsverwaltung – www.geodaten.bayern.de | Loaded from the Bavarian surveying office |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Heights worldwide | Several, all needing credit | See below | Loaded from Amazon's open data store. False needles are removed and the sea floor is raised to sea level |
| [AHN height model](https://www.ahn.nl/) | Ground heights around Amsterdam | CC0 | AHN | Converted and stored in `apps/web/public/cities/amsterdam/terrain` |
| [3DBAG v20250903](https://docs.3dbag.nl/en/copyright/) | Buildings in Amsterdam | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | © 3DBAG by tudelft3d and 3DGI | **Changed:** repacked, rounded to about 5 cm, and set on our terrain. Stored in `apps/web/public/cities/amsterdam/buildings` |
| [Overture Maps 2026-12-16.0](https://docs.overturemaps.org/attribution/) buildings | Buildings everywhere but in Amsterdam | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Microsoft, Google, and the other makers listed there, Overture Maps Foundation | **Changed:** repacked, and missing heights estimated. Those of Vilnius, Birštonas and Plungė are stored in `apps/web/public/cities/`, under each town's name. All others are loaded from Overture's newest release as you look around |
| [OpenStreetMap](https://www.openstreetmap.org/) monuments | Places of nine monuments in Vilnius, Birštonas and Plungė, and the heights of [Gediminas' Tower](https://www.openstreetmap.org/way/24569542) and the [Palace of the Grand Dukes](https://www.openstreetmap.org/way/531988263) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © OpenStreetMap contributors | Numbers typed into `packages/layers/src/landmarks/` |
| [Visit Birštonas](https://www.visitbirstonas.lt/en/sightseeing-places) | Places of ten monuments in Birštonas | Facts, not covered by a licence | Visit Birštonas | Coordinates, in `packages/layers/src/landmarks/birstonas.ts` |
| [Visit Plungė](https://www.visitplunge.com/sightseeing-places) | Places of three monuments in Plungė | Facts, not covered by a licence | Visit Plungė | Coordinates, in `packages/layers/src/landmarks/plunge.ts` |
| [Visuotinė lietuvių enciklopedija](https://www.vle.lt/) | Heights of the [observation tower in Birštonas](https://www.vle.lt/straipsnis/birstono-apzvalgos-bokstas/) and the [TV Tower in Vilnius](https://www.vle.lt/straipsnis/televizijos-ir-radijo-bokstas/) | Facts, not covered by a licence | Visuotinė lietuvių enciklopedija | Two numbers |
| [Wikipedia](https://www.wikipedia.org/) | Heights of the [Cathedral's bell tower](https://en.wikipedia.org/wiki/Vilnius_Cathedral), the [bell tower of St John's](https://en.wikipedia.org/wiki/Church_of_St._Johns,_Vilnius), the [Church of St Peter and St Paul](https://lt.wikipedia.org/wiki/Vilniaus_%C5%A1v._apa%C5%A1tal%C5%B3_Petro_ir_Povilo_ba%C5%BEny%C4%8Dia) and [Perkūnas' Oak](https://lt.wikipedia.org/wiki/Perk%C5%ABno_%C4%85%C5%BEuolas) | Facts, not covered by a licence | Wikipedia | Four heights, and the width of the oak |
| [Wikimedia Commons](https://commons.wikimedia.org/) photos | The shapes, colours and many heights of the landmarks | CC0, public domain, GFDL, CC BY and CC BY-SA in several versions, named with each photo | The authors, each with a link on the card of the landmark | Looked at and measured. No photo is shown or stored in the app. The list of all of them, with author and licence, is `apps/web/src/landmarkPhotos.json` |
| [ambientCG](https://ambientcg.com/) | Brick, roof tiles, plaster, concrete, granite, paving and planks of the landmarks up close | [CC0](https://docs.ambientcg.com/license/) | ambientCG | **Changed:** ten surfaces, smaller, with their colours made relative to the average. In `apps/web/public/landmarks/surfaces.webp` |
| Overture Maps country outlines | Deciding where each country's photos apply | ODbL 1.0 | © OpenStreetMap contributors, Overture Maps Foundation | Simplified, in `apps/web/src/cities.json` and `apps/web/src/photoRegions.json` |
| [Gaia DR4](https://www.cosmos.esa.int/web/gaia/dr4) | 9,990,096 stars, some hosts of planets that are fainter, and 247,393,544 more if the files of `pipeline/stars_all.py` are added | [CC BY-NC 3.0 IGO](https://www.cosmos.esa.int/web/gaia-users/license): **no commercial use** | ESA/Gaia/DPAC, and the wording below | **Changed:** moved to where each star is in 2027, turned into distances, brightnesses and temperatures, and rounded. Stored in `apps/web/public/stars`. Whoever puts the larger set on a host of their own passes on the same terms |
| [Hipparcos](https://www.cosmos.esa.int/web/hipparcos) | 9,904 bright stars that Gaia lacks | None is stated | ESA, 1997, The Hipparcos and Tycho Catalogues, ESA SP-1200 | Changed and stored in the same way |
| [IAU Catalog of Star Names](https://www.pas.rochester.edu/~emamajek/WGSN/IAU-CSN.txt) | Names of 446 stars | Free to use | International Astronomical Union, Working Group on Star Names | Matched to the stars, in `apps/web/public/stars/names.json` |
| [d3-celestial](https://github.com/ofrohn/d3-celestial) | Constellation lines, and other names of 4,777 stars | BSD 3-Clause | © 2015 Olaf Frohn, and the notice below | **Changed:** the ends of the lines are moved onto the stars themselves. Same file. Names are in `apps/web/public/search/designations.json` |
| [GeoNames](https://www.geonames.org/) `cities15000` | 31,844 towns for the search box | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | GeoNames | **Changed:** only names, places and numbers of inhabitants, without parts of towns and abandoned places. In `apps/web/public/search/towns.json` |
| [Crystallography Open Database](https://www.crystallography.net/cod/) | Places of the atoms in salt ([entry 9003308](https://www.crystallography.net/cod/9003308.html), Walker et al. 2004), sand ([9000775](https://www.crystallography.net/cod/9000775.html), Levien et al. 1980), iron ([9000657](https://www.crystallography.net/cod/9000657.html), Wilburn & Bassett 1978), feldspar ([9000189](https://www.crystallography.net/cod/9000189.html), Bailey 1969), calcium hydroxide ([1001768](https://www.crystallography.net/cod/1001768.html), Desgranges et al. 1993) and cellulose ([4114994](https://www.crystallography.net/cod/4114994.html), Nishiyama et al. 2002) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | Crystallography Open Database | **Changed:** every atom of one block of each crystal written out. In `apps/web/src/crystals.json` |
| [Protein Data Bank](https://www.rcsb.org/) | Places of the atoms in photosystem II of a pea ([entry 5XNL](https://www.rcsb.org/structure/5XNL), Su et al. 2017) and in keratin of skin ([3TNU](https://www.rcsb.org/structure/3TNU), Lee et al. 2012), and the shape of the pigment cyanidin (from [6QCH](https://www.rcsb.org/structure/6QCH)) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | RCSB Protein Data Bank | **Changed:** turned, moved and rounded, and for keratin every atom of one block of the crystal written out. In `apps/web/public/things/leaf.bin`, `hair.bin` and `petal.bin` |
| [Hardened cement, X-ray scan](https://doi.org/10.5281/zenodo.2533863) | The inside of the cement in the concrete | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Cuesta et al. 2019 | **Changed:** one cut through sample PC, with other greys. In `apps/web/public/things/concrete-1.webp` |
| [Leaves, X-ray scans](https://doi.org/10.5281/zenodo.3606064) | The cells of maple (*Acer monspessulanum*) and reed grass (*Calamagrostis arundinacea*) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Théroux-Rancourt et al. 2020 | **Changed:** one cut through each, in colours that were added. In `apps/web/public/things/leaf-1.webp` and `grass-1.webp` |
| [EMPIAR-12659](https://www.ebi.ac.uk/empiar/EMPIAR-12659/) | Cells in a leaf of *Nicotiana benthamiana*, a relative of tobacco, by electron microscope | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | Czymmek, Burch-Smith and Hurník Konečná 2025 | **Changed:** two cuts through some of its slices, in colours that were added. In `apps/web/public/things/leaf-2.webp` and `grass-2.webp` |
| [EMPIAR-11831](https://www.ebi.ac.uk/empiar/EMPIAR-11831/) | A chloroplast and the wall of a cell of tobacco, by electron microscope | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) | Wickramanayake and Czymmek 2024 | **Changed:** two pieces of three slices put together, in colours that were added. In `apps/web/public/things/leaf-3.webp` and `grass-3.webp` |
| [*Gilia stellata* petals, light microscope](https://doi.org/10.6084/m9.figshare.5258662) | The cells of the petal | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as [registered with its DOI](https://api.datacite.org/dois/10.6084/m9.figshare.5258662). The page itself names no licence | Jacob Landis 2017 | **Changed:** one cut, in colours that were added. In `apps/web/public/things/petal-1.webp` |
| [van Beest et al. 1990](https://doi.org/10.1103/PhysRevLett.64.1955) | The forces between the atoms of the simulated glass | None needed for facts | van Beest, Kramer and van Santen 1990 | The simulation is our own, in `pipeline/simulate.py`. In `apps/web/public/things/glass.bin` |
| [Wu et al. 2006](https://doi.org/10.1063/1.2136877) | The forces between the molecules of water in the simulated sap | None needed for facts | Wu, Tepper and Voth 2006 | The simulation is our own, in `pipeline/simulate.py`. In `apps/web/public/things/petal.bin` |
| [NASA Trek](https://trek.nasa.gov) maps | Mercury (MESSENGER), the Moon (Lunar Reconnaissance Orbiter) and Mars (Viking) | None is stated. [NASA pictures are generally free of copyright](https://www.nasa.gov/nasa-brand-center/images-and-media/) | NASA | Loaded from NASA as you look around |
| [LOLA height map](https://astrogeology.usgs.gov/search/map/moon_lro_lola_dem_118m) | Heights of the Moon | Public domain | NASA, LRO LOLA team, Arizona State University (Neumann 2010), USGS | **Changed:** from [LDEM_64](https://imbrium.mit.edu/DATA/LOLA_GDR/CYLINDRICAL/IMG/) and, around seven places, the 118 m mosaic. Resampled and rounded to 2 m, in `apps/web/public/relief/moon` |
| [MOLA and HRSC height maps](https://astrogeology.usgs.gov/search/map/mars_mgs_mola_mex_hrsc_blended_dem_global_200m) | Heights of Mars | MOLA is CC0. HRSC, around five places, is [CC BY-SA 3.0 IGO](https://creativecommons.org/licenses/by-sa/3.0/igo/) | NASA MGS MOLA; ESA/DLR/FU Berlin (HRSC, Fergason et al. 2018), USGS | **Changed:** resampled and rounded to 2 m, in `apps/web/public/relief/mars`. The files whose names start with 6 contain HRSC data and keep its licence |
| [Gazetteer of Planetary Nomenclature](https://planetarynames.wr.usgs.gov/) | Names of places on the Moon, Mars, Venus and Mercury in the search box | Public domain | International Astronomical Union (IAU) and United States Geological Survey (USGS) | **Changed:** only names, kinds in plain words, places and sizes. In `apps/web/public/search/planets.json` |
| [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/) | Planets of other stars, and distances of about 200 of those stars | Free to use, with credit | NASA Exoplanet Archive, and the wording below | **Changed:** gaps in orbits filled in with Kepler's law, rounded, and matched to our stars. How the orbits are turned and what the planets look like is made up. In `apps/web/public/stars/planets.json` |
| [Solar System Scope textures](https://www.solarsystemscope.com/textures/) | Venus, Jupiter, Saturn and its rings, Uranus and Neptune | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Solar System Scope | Unchanged, in `apps/web/public/planets`. By the makers' own account, colours are strengthened and gaps in the maps are filled with invented ground |
| [Table of dwarf star properties](https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt) | Sizes of red dwarfs | None is stated | E. Mamajek, after [Pecaut & Mamajek 2013](https://ui.adsabs.harvard.edu/abs/2013ApJS..208....9P) | 13 pairs of numbers, in `packages/layers/src/starLooks.ts` |
| [DESI DR1](https://data.desi.lbl.gov/doc/releases/dr1/) clustering catalogues v1.5 | 11,242,949 galaxies and quasars | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | DESI Collaboration, and the wording below | **Changed:** redshifts turned into distances, sizes and colours worked out from brightness, and rounded. Stored in `apps/web/public/galaxies` |
| [Cosmicflows-4](https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=J/ApJ/944/94) | Distances of 55,877 nearer galaxies | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Tully et al. 2023, ApJ 944, 94](https://doi.org/10.3847/1538-4357/ac94d8) | Changed and stored in the same way |
| [OpenNGC](https://github.com/mattiaverga/OpenNGC) | Names, shapes and tilts of 10,249 galaxies | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Mattia Verga | **Changed:** only galaxies, matched to the two lists above. In `apps/web/public/galaxies/names.json` and `apps/web/public/search/galaxies.json` |
| [Planck 2018 SMICA map](https://www.cosmos.esa.int/web/planck/planck-data-use) | The microwave background | [CC BY-NC 3.0 IGO](https://cosmos.esa.int/web/esdc/terms-and-conditions): **no commercial use** | ESA/Planck, and the wording below | **Changed:** made into one picture with less detail, in made-up colours. In `apps/web/public/galaxies/background.jpg` |
| Distances of dwarf galaxies | Nine galaxies that the lists above lack or misplace | Facts, not covered by a licence | [McConnachie 2012, AJ 144, 4](https://doi.org/10.1088/0004-6256/144/1/4), and Tully et al. 2009 for the Circinus Galaxy | Nine numbers, in `pipeline/galaxies.py` |
| Spiral arms of the Milky Way | The picture of our galaxy from outside | Facts, not covered by a licence | [Reid et al. 2019, ApJ 885, 131](https://doi.org/10.3847/1538-4357/ab4a11), table 2 | The shapes of six arms, in `apps/web/src/placeholder/clouds.ts` |

Positions of the planets are worked out by [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT, © 2019-2023 Don Cross). Their sizes are from the [IAU report on coordinates, 2015](https://doi.org/10.1007/s10569-017-9805-5) by Archinal et al. 2018: facts, not covered by a licence.

The models of the landmarks were made for this app, by eye and from measurements. No 3D model or drawing by anybody else is copied here.

**Newer works.** Some landmarks may still be protected by copyright: the TV Tower (1980), the observation tower in Birštonas (2019) and statues of the last decades. Lithuania lets people show buildings and sculptures that stand permanently in public places, but not for commercial use ([law VIII-1185](https://e-seimas.lrs.lt/portal/legalAct/lt/TAD/TAIS.81676/asr), Article 28, as [summed up by Wikimedia Commons](https://commons.wikimedia.org/wiki/Commons:Copyright_rules_by_territory/Lithuania)). This app is free and not commercial. Whoever wants to sell something made from it has to take out those models or ask their makers, whom the cards name where they are known. This is our reading and not legal advice.

The building files of the three Lithuanian towns and the country outlines are databases derived from ODbL data, so they are offered under ODbL 1.0 too. The scripts that made them are in `pipeline/`. The two lists of galaxy names are adapted from OpenNGC, so they are offered under CC BY-SA 4.0.

### Only with a key of one's own

| Data | Where it appears | Licence | Credit | How it is used |
|---|---|---|---|---|
| [Google Photorealistic 3D Tiles](https://developers.google.com/maps/documentation/tile/policies) | Ground, buildings and trees below 50 km, once somebody enters a key under *Google 3D* | [Terms of Google Maps Platform](https://cloud.google.com/maps-platform/terms), between Google and the owner of the key. Not available with a billing address in the [European Economic Area](https://developers.google.com/maps/comms/eea/map-tiles) | Google Maps, and the makers that Google names with each tile | Loaded from Google as you look around. Only drawn: nothing is stored, measured or worked out from it |
| [EGM96](https://geographiclib.sourceforge.io/C++/doc/geoid.html) | Places those tiles at the right height | None is stated. It was made by two agencies of the United States | NASA and NGA, as repacked for GeographicLib by Charles Karney | **Changed:** every half a degree, rounded to a centimetre, in `apps/web/public/sea-level.bin` |

They are drawn with [3d-tiles-renderer](https://github.com/NASA-AMMOS/3DTilesRendererJS) (Apache 2.0, © California Institute of Technology).

### Exoplanet credits

This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with the National Aeronautics and Space Administration under the Exoplanet Exploration Program. The archive is described by [Christiansen et al. 2025](https://doi.org/10.3847/PSJ/ade3c2).

### Gaia credits

[Required wording](https://gea.esac.esa.int/archive/documentation/GDR4/Miscellaneous/sec_credit_and_citation_instructions/):

> This work has made use of data from the European Space Agency (ESA) mission Gaia (https://www.cosmos.esa.int/gaia), processed by the Gaia Data Processing and Analysis Consortium (DPAC, https://www.cosmos.esa.int/web/gaia/dpac/consortium). Funding for the DPAC has been provided by national institutions, in particular the institutions participating in the Gaia Multilateral Agreement.

The star files are adapted from Gaia, so nobody may use them commercially without ESA's agreement.

### DESI credits

DESI Collaboration et al. 2026, *Data Release 1 of the Dark Energy Spectroscopic Instrument*. [Required wording](https://data.desi.lbl.gov/doc/acknowledgments/):

> This research used data obtained with the Dark Energy Spectroscopic Instrument (DESI). DESI construction and operations is managed by the Lawrence Berkeley National Laboratory. This material is based upon work supported by the U.S. Department of Energy, Office of Science, Office of High-Energy Physics, under Contract No. DE–AC02–05CH11231, and by the National Energy Research Scientific Computing Center, a DOE Office of Science User Facility under the same contract. Additional support for DESI was provided by the U.S. National Science Foundation (NSF), Division of Astronomical Sciences under Contract No. AST-0950945 to the NSF’s National Optical-Infrared Astronomy Research Laboratory; the Science and Technology Facilities Council of the United Kingdom; the Gordon and Betty Moore Foundation; the Heising-Simons Foundation; the French Alternative Energies and Atomic Energy Commission (CEA); the National Council of Humanities, Science and Technology of Mexico (CONAHCYT); the Ministry of Science and Innovation of Spain (MICINN), and by the DESI Member Institutions: www.desi.lbl.gov/collaborating-institutions. The DESI collaboration is honored to be permitted to conduct scientific research on I’oligam Du’ag (Kitt Peak), a mountain with particular significance to the Tohono O’odham Nation. Any opinions, findings, and conclusions or recommendations expressed in this material are those of the author(s) and do not necessarily reflect the views of the U.S. National Science Foundation, the U.S. Department of Energy, or any of the listed funding agencies.

### Planck credits

> Based on observations obtained with Planck (http://www.esa.int/Planck), an ESA science mission with instruments and contributions directly funded by ESA Member States, NASA, and Canada.

### d3-celestial licence

> Copyright (c) 2015, Olaf Frohn
> All rights reserved.
>
> Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
>
> 1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
>
> 2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
>
> 3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.
>
> THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

### Terrain Tiles credits

[Required wording](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) from the people who assembled them:

- ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736
- Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017
- Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich
- Canada terrain data contains information licensed under the Open Government Licence – Canada
- Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers
- Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration
- Mexico terrain data source: INEGI, Continental relief, 2016
- New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved)
- Norway terrain data © Kartverket
- United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved
- United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey

## Looked at and not used

| Data | Why not |
|---|---|
| Vilnius's own 3D building model | No licence is stated, so it would need the city's permission |
| National laser scans of Lithuania | They would give exact heights. [Those of 2017](https://data.gov.lt/datasets/2567/) are CC BY 4.0, but have to be ordered with an account. [Newer ones](https://data.gov.lt/datasets/3987/) state no licence |
| [TV Tower on Sketchfab](https://sketchfab.com/), by meshkamenas | CC BY, but it can only be downloaded with an account. Other scans of these landmarks there are not open |
| [Height of the Freedom Monument in Plungė](https://militaryheritagetourism.info/en/military/sites/view/835) | The 18 m are given for the first monument, of 1931. The shadow of today's is that of one about 15 m tall |
| Height of Druskupis in OpenStreetMap | It says 8 m, but photos from its building and from inside show less than 4 m |
| Google Earth, Google's 3D Tiles and Street View | Their terms do not allow measuring or copying from them |
