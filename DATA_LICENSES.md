# Data sources and licences

The code and the data have separate terms. Anyone who copies the app must keep these credits. The top right corner of the page credits whatever is in view, and *All credits* there lists everything. That list is in `apps/web/src/credits.ts`, and a test checks it against this file.

## Used now

| Data | Where it appears | Licence | Credit | How it is used |
|---|---|---|---|---|
| [Actueel_orthoHR aerial photos](https://www.beeldmateriaal.nl/), served by PDOK | Ground and roofs in the Netherlands, map levels 12 to 21 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | © Beeldmateriaal.nl | Loaded from PDOK as you look around |
| [ORT10LT orthophoto](https://www.geoportal.lt/) | Ground and roofs in Lithuania, map levels 12 to 18 | [CC BY 4.0](https://www.geoportal.lt/geoportal/atviri-duomenys) | Nacionalinė žemės tarnyba, © geoportal.lt | Loaded from geoportal.lt; tiles are cut and joined to fit our grid |
| [EOxCloudless 2016](https://cloudless.eox.at), layer `s2cloudless_3857` | Everywhere else | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as stated for this layer in the [service listing](https://tiles.maps.eox.at/wmts/1.0.0/WMTSCapabilities.xml) | EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016) | Loaded from EOX. Later years are non-commercial, so they are not used |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Heights worldwide | Several, all needing credit | See below | Loaded from Amazon's open data store. False needles are removed and the sea floor is raised to sea level |
| [AHN height model](https://www.ahn.nl/) | Ground heights around Amsterdam | CC0 | AHN | Converted and stored in `apps/web/public/cities/amsterdam/terrain` |
| [3DBAG v20250903](https://docs.3dbag.nl/en/copyright/) | Buildings in Amsterdam | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | © 3DBAG by tudelft3d and 3DGI | **Changed:** repacked, rounded to about 5 cm, and set on our terrain. Stored in `apps/web/public/cities/amsterdam/buildings` |
| [Overture Maps 2026-12-16.0](https://docs.overturemaps.org/attribution/) buildings | Buildings in Vilnius, Birštonas and Plungė | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Overture Maps Foundation | **Changed:** repacked, and missing heights estimated. Stored in `apps/web/public/cities/`, under each town's name |
| Overture Maps country outlines | Deciding where each country's photos apply | ODbL 1.0 | © OpenStreetMap contributors, Overture Maps Foundation | Simplified, in `apps/web/src/cities.json` |
| [Gaia DR4](https://www.cosmos.esa.int/web/gaia/dr4) | 9,990,096 stars | [CC BY-NC 3.0 IGO](https://www.cosmos.esa.int/web/gaia-users/license): **no commercial use** | ESA/Gaia/DPAC, and the wording below | **Changed:** moved to where each star is in 2027, turned into distances, brightnesses and temperatures, and rounded. Stored in `apps/web/public/stars` |
| [Hipparcos](https://www.cosmos.esa.int/web/hipparcos) | 9,904 bright stars that Gaia lacks | None is stated | ESA, 1997, The Hipparcos and Tycho Catalogues, ESA SP-1200 | Changed and stored in the same way |
| [IAU Catalog of Star Names](https://www.pas.rochester.edu/~emamajek/WGSN/IAU-CSN.txt) | Names of 446 stars | Free to use | International Astronomical Union, Working Group on Star Names | Matched to the stars, in `apps/web/public/stars/names.json` |
| [d3-celestial](https://github.com/ofrohn/d3-celestial) | Constellation lines, and other names of 4,777 stars | BSD 3-Clause | © 2015 Olaf Frohn, and the notice below | **Changed:** the ends of the lines are moved onto the stars themselves. Same file. Names are in `apps/web/public/search/designations.json` |
| [GeoNames](https://www.geonames.org/) `cities15000` | 31,844 towns for the search box | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | GeoNames | **Changed:** only names, places and numbers of inhabitants, without parts of towns and abandoned places. In `apps/web/public/search/towns.json` |
| [NASA Trek](https://trek.nasa.gov) maps | Mercury (MESSENGER), the Moon (Lunar Reconnaissance Orbiter) and Mars (Viking) | None is stated. [NASA pictures are generally free of copyright](https://www.nasa.gov/nasa-brand-center/images-and-media/) | NASA | Loaded from NASA as you look around |
| [Solar System Scope textures](https://www.solarsystemscope.com/textures/) | Venus, Jupiter, Saturn and its rings, Uranus and Neptune | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Solar System Scope | Unchanged, in `apps/web/public/planets`. By the makers' own account, colours are strengthened and gaps in the maps are filled with invented ground |
| [Table of dwarf star properties](https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt) | Sizes of red dwarfs | None is stated | E. Mamajek, after [Pecaut & Mamajek 2013](https://ui.adsabs.harvard.edu/abs/2013ApJS..208....9P) | 13 pairs of numbers, in `packages/layers/src/starLooks.ts` |

| [DESI DR1](https://data.desi.lbl.gov/doc/releases/dr1/) clustering catalogues v1.5 | 11,242,949 galaxies and quasars | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | DESI Collaboration, and the wording below | **Changed:** redshifts turned into distances, sizes and colours worked out from brightness, and rounded. Stored in `apps/web/public/galaxies` |
| [Cosmicflows-4](https://vizier.cds.unistra.fr/viz-bin/VizieR?-source=J/ApJ/944/94) | Distances of 55,877 nearer galaxies | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [Tully et al. 2023, ApJ 944, 94](https://doi.org/10.3847/1538-4357/ac94d8) | Changed and stored in the same way |
| [OpenNGC](https://github.com/mattiaverga/OpenNGC) | Names, shapes and tilts of 10,249 galaxies | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Mattia Verga | **Changed:** only galaxies, matched to the two lists above. In `apps/web/public/galaxies/names.json` and `apps/web/public/search/galaxies.json` |
| [Planck 2018 SMICA map](https://www.cosmos.esa.int/web/planck/planck-data-use) | The microwave background | [CC BY-NC 3.0 IGO](https://cosmos.esa.int/web/esdc/terms-and-conditions): **no commercial use** | ESA/Planck, and the wording below | **Changed:** made into one picture with less detail, in made-up colours. In `apps/web/public/galaxies/background.jpg` |
| Distances of dwarf galaxies | Nine galaxies that the lists above lack or misplace | Facts, not covered by a licence | [McConnachie 2012, AJ 144, 4](https://doi.org/10.1088/0004-6256/144/1/4), and Tully et al. 2009 for the Circinus Galaxy | Nine numbers, in `pipeline/galaxies.py` |
| Spiral arms of the Milky Way | The picture of our galaxy from outside | Facts, not covered by a licence | [Reid et al. 2019, ApJ 885, 131](https://doi.org/10.3847/1538-4357/ab4a11), table 2 | The shapes of six arms, in `apps/web/src/placeholder/clouds.ts` |

Positions of the planets are worked out by [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT, © 2019-2023 Don Cross). Their sizes are from the [IAU report on coordinates, 2015](https://doi.org/10.1007/s10569-017-9805-5) by Archinal et al. 2018: facts, not covered by a licence.

The building files of the three Lithuanian towns and the country outlines are databases derived from ODbL data, so they are offered under ODbL 1.0 too. The scripts that made them are in `pipeline/`. The two lists of galaxy names are adapted from OpenNGC, so they are offered under CC BY-SA 4.0.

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
| Google Photorealistic 3D Tiles | Not available to projects under EEA terms, and needs a key |
