"""Downloads what the history of the universe starts from: about 275 MB.

CSiBORG is 101 simulations of our own neighbourhood, whose beginnings were worked out from
69,000 galaxies around us. Its authors published where the lumps of matter are in each of
them today (Hutt et al. 2022, CC BY 4.0). A list of 14 clusters from another study, Manticore
(McAlpine et al. 2025), is only used to pick one of the 101 and to check the result.
"""
import tarfile

from common import DATA, download

FOLDER = DATA / "cosmic-web"
LUMPS = "https://zenodo.org/api/records/5851241/files/FOF_catalogues.tar.gz/content"
CLUSTERS = "https://digitaltwin.fysik.su.se/downloads/manticore-local-clusters.csv"


def main():
    download(CLUSTERS, FOLDER / "clusters.csv")
    archive = download(LUMPS, FOLDER / "lumps.tar.gz")
    with tarfile.open(archive) as file:
        file.extractall(FOLDER, filter="data")
    print(f"{len(list((FOLDER / 'FOF_catalogues').glob('*.dat')))} versions of our neighbourhood")


if __name__ == "__main__":
    main()
