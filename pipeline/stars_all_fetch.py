"""Downloads every star of Gaia DR4 with a usable distance: about 257 million of 2 billion.

The whole catalogue is 581 GB. Only the columns needed are read, about 102 GB, and
of those only the stars whose distance signal is at least five times its error are
kept, about 8 GB in `data/stars-all/`. Stop it at any time: it carries on where it
left off. It stays within 1 GB of memory.
"""
import re
import time

import duckdb

from common import DATA, download

FOLDER = DATA / "stars-all"
BULK = "https://cdn.gea.esac.esa.int/Gaia/gdr4/GaiaSource/"
FILES_AT_ONCE = 24
# Angles as whole numbers of a ten-millionth of a degree: 0.0004 arcseconds.
COLUMNS = """
source_id, round(ra * 1e7)::UINTEGER AS ra, round(dec * 1e7)::INTEGER AS dec, parallax::FLOAT AS parallax, parallax_over_error::FLOAT AS signal,
pmra::FLOAT AS pmra, pmdec::FLOAT AS pmdec, phot_g_mean_mag::FLOAT AS g, bp_rp::FLOAT AS colour
"""


def main():
    FOLDER.mkdir(parents=True, exist_ok=True)
    listing = download(BULK + "_data_file_sizes.txt", FOLDER / "files.txt").read_text()
    urls = [BULK + name for name in re.findall(r"\./(\S+\.parquet)", listing)]
    db = duckdb.connect()
    db.execute("INSTALL httpfs; LOAD httpfs; SET threads = 6; SET memory_limit = '1GB'; SET preserve_insertion_order = false")
    db.execute("SET http_timeout = 60; SET http_retries = 6; SET enable_progress_bar = false")
    starts = [first for first in range(0, len(urls), FILES_AT_ONCE) if not (FOLDER / f"gaia-{first:04}.parquet").exists()]
    print(f"{len(starts)} parts to go", flush=True)
    for done, first in enumerate(starts, 1):
        path = FOLDER / f"gaia-{first:04}.parquet"
        partial = path.with_suffix(".part")
        started = time.time()
        for attempt in range(5):
            try:
                db.execute(f"""
                    COPY (SELECT {COLUMNS} FROM read_parquet({urls[first:first + FILES_AT_ONCE]!r}, hive_partitioning = false)
                          WHERE parallax_over_error > 5 AND phot_g_mean_mag IS NOT NULL)
                    TO '{partial.as_posix()}' (FORMAT parquet, COMPRESSION zstd)
                """)
                break
            except duckdb.Error as error:
                if attempt == 4:
                    raise
                print(f"{path.name}: {error}, trying again", flush=True)
                time.sleep(10 * (attempt + 1))
        partial.replace(path)
        print(f"{done}/{len(starts)} {path.name}: {path.stat().st_size / 1e6:.0f} MB in {time.time() - started:.0f} s", flush=True)


if __name__ == "__main__":
    main()
