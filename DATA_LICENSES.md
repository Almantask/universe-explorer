# Data sources and licences

The code and the data have separate terms. Anyone who copies the app must keep these credits. The page shows the short form in its top right corner.

## Used now

| Data | Where it appears | Licence | Credit | How it is used |
|---|---|---|---|---|
| [Actueel_orthoHR aerial photos](https://www.beeldmateriaal.nl/), served by PDOK | Ground and roofs in the Netherlands, map levels 12 to 21 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | © Beeldmateriaal.nl | Loaded from PDOK as you look around |
| [ORT10LT orthophoto](https://www.geoportal.lt/) | Ground and roofs in Lithuania, map levels 12 to 18 | [CC BY 4.0](https://www.geoportal.lt/geoportal/atviri-duomenys) | Nacionalinė žemės tarnyba, © geoportal.lt | Loaded from geoportal.lt; tiles are cut and joined to fit our grid |
| [EOxCloudless 2016](https://cloudless.eox.at), layer `s2cloudless_3857` | Everywhere else | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as stated for this layer in the [service listing](https://tiles.maps.eox.at/wmts/1.0.0/WMTSCapabilities.xml) | EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016) | Loaded from EOX. Later years are non-commercial, so they are not used |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Heights worldwide | Several, all needing credit | See below | Loaded from Amazon's open data store. False needles are removed and the sea floor is raised to sea level |
| [AHN height model](https://www.ahn.nl/) | Ground heights around Amsterdam | CC0 | AHN | Converted and stored in `apps/web/public/cities/amsterdam/terrain` |
| [3DBAG v20250903](https://docs.3dbag.nl/en/copyright/) | Buildings in Amsterdam | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | © 3DBAG by tudelft3d and 3DGI | **Changed:** repacked, rounded to about 5 cm, and set on our terrain. Stored in `apps/web/public/cities/amsterdam/buildings` |
| [Overture Maps 2026-12-16.0](https://docs.overturemaps.org/attribution/) buildings | Buildings in Vilnius | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) | © OpenStreetMap contributors, Overture Maps Foundation | **Changed:** repacked, and missing heights estimated. Stored in `apps/web/public/cities/vilnius/buildings` |
| Overture Maps country outlines | Deciding where each country's photos apply | ODbL 1.0 | © OpenStreetMap contributors, Overture Maps Foundation | Simplified, in `apps/web/src/cities.json` |
| [Gaia DR4](https://www.cosmos.esa.int/web/gaia/dr4) | 9,990,096 stars | [CC BY-NC 3.0 IGO](https://www.cosmos.esa.int/web/gaia-users/license): **no commercial use** | ESA/Gaia/DPAC, and the wording below | **Changed:** moved to where each star is in 2027, turned into distances, brightnesses and temperatures, and rounded. Stored in `apps/web/public/stars` |
| [Hipparcos](https://www.cosmos.esa.int/web/hipparcos) | 9,904 bright stars that Gaia lacks | None is stated | ESA, 1997, The Hipparcos and Tycho Catalogues, ESA SP-1200 | Changed and stored in the same way |
| [IAU Catalog of Star Names](https://www.pas.rochester.edu/~emamajek/WGSN/IAU-CSN.txt) | Names of 446 stars | Free to use | International Astronomical Union, Working Group on Star Names | Matched to the stars, in `apps/web/public/stars/names.json` |
| [d3-celestial](https://github.com/ofrohn/d3-celestial) | Constellation lines | BSD 3-Clause | © 2015 Olaf Frohn, and the notice below | **Changed:** the ends of the lines are moved onto the stars themselves. Same file |
| [NASA Trek](https://trek.nasa.gov) maps | Mercury (MESSENGER), the Moon (Lunar Reconnaissance Orbiter) and Mars (Viking) | None is stated. [NASA pictures are generally free of copyright](https://www.nasa.gov/nasa-brand-center/images-and-media/) | NASA | Loaded from NASA as you look around |
| [Solar System Scope textures](https://www.solarsystemscope.com/textures/) | Venus, Jupiter, Saturn and its rings, Uranus and Neptune | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Solar System Scope | Unchanged, in `apps/web/public/planets`. By the makers' own account, colours are strengthened and gaps in the maps are filled with invented ground |
| [Table of dwarf star properties](https://www.pas.rochester.edu/~emamajek/EEM_dwarf_UBVIJHK_colors_Teff.txt) | Sizes of red dwarfs | None is stated | E. Mamajek, after [Pecaut & Mamajek 2013](https://ui.adsabs.harvard.edu/abs/2013ApJS..208....9P) | 13 pairs of numbers, in `packages/layers/src/starLooks.ts` |

Positions of the planets are worked out by [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT, © 2019-2023 Don Cross).

The Vilnius building files and the country outlines are databases derived from ODbL data, so they are offered under ODbL 1.0 too. The scripts that made them are in `pipeline/`.

### Gaia credits

[Required wording](https://gea.esac.esa.int/archive/documentation/GDR4/Miscellaneous/sec_credit_and_citation_instructions/):

> This work has made use of data from the European Space Agency (ESA) mission Gaia (https://www.cosmos.esa.int/gaia), processed by the Gaia Data Processing and Analysis Consortium (DPAC, https://www.cosmos.esa.int/web/gaia/dpac/consortium). Funding for the DPAC has been provided by national institutions, in particular the institutions participating in the Gaia Multilateral Agreement.

The star files are adapted from Gaia, so nobody may use them commercially without ESA's agreement.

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
