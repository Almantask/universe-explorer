"""Downloads the brightest stars from ESA: Gaia DR4, and Hipparcos for those Gaia lacks.

Gaia's stars come from its bulk store, reading only the columns needed: about 5 GB
of the 29 GB of stars whose speed towards us is known. That is 97% of all stars down
to magnitude 13.6 with a usable distance. Most of the rest are hot stars, and
Hipparcos has nearly all of those down to magnitude 8. Asking the archive for them
instead does not work: it answers with at most 50,000 rows, without saying when it
has cut an answer short, and stops any question that takes over a minute.
"""
import re
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor

import duckdb
from astropy.io import fits

from common import DATA, _opener, download, download_all

FOLDER = DATA / "stars"
BULK = "https://cdn.gea.esac.esa.int/Gaia/gdr4/GaiaSourceWithRv/"
ARCHIVE = "https://gea.esac.esa.int/tap-server/tap/async"
# An answer this long has been cut short.
ROW_LIMIT = 50_000

FAINTEST = 13.6
COLUMNS = "source_id, ra, dec, parallax, pmra, pmdec, radial_velocity, phot_g_mean_mag, bp_rp"
# A distance is only used if its signal is at least five times its error.
USABLE = "parallax_over_error > 5"
HIPPARCOS = """
SELECT n.hip, n.ra, n.dec, n.plx, n.e_plx, n.pm_ra, n.pm_de, n.hp_mag, n.b_v, h.vmag
FROM public.hipparcos_newreduction AS n LEFT JOIN public.hipparcos AS h ON n.hip = h.hip
WHERE n.hip >= {low} AND n.hip < {high}
"""

NAMES = "https://www.pas.rochester.edu/~emamajek/WGSN/IAU-CSN.txt"
FIGURES = "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/"
JOB = re.compile(rb"jobId>(?:<!.CDATA.)?([^<\]]+)")


# --- The bulk store -----------------------------------------------------------


def bulk():
    listing = download(BULK + "_data_file_sizes.txt", FOLDER / "rv_files.txt").read_text()
    urls = [BULK + name for name in re.findall(r"\./(\S+\.parquet)", listing)]
    db = duckdb.connect()
    db.execute("INSTALL httpfs; LOAD httpfs; SET threads = 12; SET http_timeout = 60; SET http_retries = 5")
    step = 60
    for first in range(0, len(urls), step):
        path = FOLDER / f"rv-{first:04}.parquet"
        if path.exists():
            continue
        started = time.time()
        partial = path.with_suffix(".part")
        db.execute(f"""
            COPY (SELECT {COLUMNS} FROM read_parquet({urls[first:first + step]!r}, hive_partitioning = false)
                  WHERE phot_g_mean_mag < {FAINTEST} AND {USABLE})
            TO '{partial.as_posix()}' (FORMAT parquet)
        """)
        partial.replace(path)
        print(f"{path.name}: {path.stat().st_size / 1e6:.0f} MB in {time.time() - started:.0f} s", flush=True)


# --- The archive --------------------------------------------------------------


def read(url, data=None):
    with _opener.open(url, data, timeout=120) as response:
        return response.read()


def query(name, adql, attempts=5):
    """Run a query on the server, wait for it, and keep the answer. Returns its rows."""
    path = FOLDER / f"{name}.fits"
    form = {"REQUEST": "doQuery", "LANG": "ADQL", "FORMAT": "fits", "PHASE": "RUN", "QUERY": " ".join(adql.split())}
    for attempt in range(attempts):
        if path.exists():
            break
        try:
            started = time.time()
            # The answer to the request redirects to the job's own page.
            job = f"{ARCHIVE}/{JOB.search(read(ARCHIVE, urllib.parse.urlencode(form).encode())).group(1).decode()}"
            while (phase := read(f"{job}/phase").decode()) in ("PENDING", "QUEUED", "EXECUTING"):
                time.sleep(3)
            if phase != "COMPLETED":
                raise OSError(f"the archive answered {phase}")
            partial = path.with_suffix(".part")
            partial.write_bytes(read(f"{job}/results/result"))
            partial.replace(path)
            print(f"{name}: {time.time() - started:.0f} s", flush=True)
        except OSError as error:
            print(f"{name}: {error}, trying again", flush=True)
            time.sleep(10 * (attempt + 1))
    with fits.open(path) as file:
        rows = len(file[1].data)
    if rows >= ROW_LIMIT:
        path.unlink()
        raise RuntimeError(f"{name}: the answer was cut short at {rows} rows")
    return rows


def main():
    FOLDER.mkdir(parents=True, exist_ok=True)
    download_all([
        (NAMES, FOLDER / "names.txt"),
        (FIGURES + "constellations.lines.json", FOLDER / "lines.json"),
        (FIGURES + "constellations.json", FOLDER / "constellations.json"),
    ])
    hipparcos = [(f"hipparcos-{low}", HIPPARCOS.format(low=low, high=low + 40_000)) for low in range(0, 160_000, 40_000)]
    # The archive refuses more than a few questions at once.
    with ThreadPoolExecutor(3) as pool:
        answers = [pool.submit(query, *job) for job in hipparcos]
        bulk()
        print("Hipparcos rows:", sum(answer.result() for answer in answers), flush=True)


if __name__ == "__main__":
    main()
