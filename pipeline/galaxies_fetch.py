"""Downloads the galaxies, and the oldest light there is: about 1.6 GB in all.

DESI DR1 has the distant galaxies and quasars, Cosmicflows-4 the near ones with
distances that were measured rather than worked out from their speed, OpenNGC their
names and shapes, and Planck the microwave background.
"""
import shutil
import time
from concurrent.futures import ThreadPoolExecutor

from common import DATA, _opener

FOLDER = DATA / "galaxies"
DESI = "https://data.desi.lbl.gov/public/dr1/survey/catalogs/dr1/LSS/iron/LSScats/v1.5/{}_{}_clustering.dat.fits"
# Bright nearby galaxies, luminous red ones, ones busy making stars, and quasars. Each comes as a northern and a southern part.
KINDS = ("BGS_ANY", "LRG", "ELG_LOPnotqso", "QSO")
# The American copy of VizieR; the French original is at vizier.cds.unistra.fr.
NEARBY = (
    "https://vizier.cfa.harvard.edu/viz-bin/asu-tsv?-source=J/ApJ/944/94/table2&-out.max=unlimited"
    "&-out=PGC&-out=Vcmb&-out=DM&-out=e_DM&-out=DMtf&-out=DMfp&-out=DMsbf&-out=RAJ2000&-out=DEJ2000"
)
NAMES = "https://raw.githubusercontent.com/mattiaverga/OpenNGC/master/database_files/{}.csv"
BACKGROUND = "https://irsa.ipac.caltech.edu/data/Planck/release_3/all-sky-maps/maps/component-maps/cmb/COM_CMB_IQU-smica-nosz_2048_R3.00_full.fits"


def fetch(url, name, attempts=4):
    """Fetch once and keep it, a piece at a time because these files are large."""
    path = FOLDER / name
    if path.exists():
        return
    partial = path.with_name(path.name + ".part")
    started = time.time()
    for attempt in range(attempts):
        try:
            with _opener.open(url, timeout=60) as response, partial.open("wb") as file:
                shutil.copyfileobj(response, file, 1 << 20)
                expected = response.headers.get("Content-Length")
            if expected and partial.stat().st_size != int(expected):
                raise OSError(f"only {partial.stat().st_size:,} of {int(expected):,} bytes arrived")
            partial.replace(path)
            print(f"{name}: {path.stat().st_size / 1e6:.1f} MB in {time.time() - started:.0f} s", flush=True)
            return
        except OSError as error:
            print(f"{name}: {error}, trying again", flush=True)
            time.sleep(2**attempt)
    raise RuntimeError(f"{url} did not download")


def main():
    FOLDER.mkdir(parents=True, exist_ok=True)
    files = [(NEARBY, "cosmicflows4.tsv"), (NAMES.format("NGC"), "ngc.csv"), (NAMES.format("addendum"), "ngc-addendum.csv"), (BACKGROUND, "planck-smica.fits")]
    files += [(DESI.format(kind, cap), f"desi-{kind}-{cap}.fits") for kind in KINDS for cap in ("NGC", "SGC")]
    with ThreadPoolExecutor(4) as pool:
        for done in [pool.submit(fetch, *file) for file in files]:
            done.result()


if __name__ == "__main__":
    main()
