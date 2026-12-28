"""Downloads what the history of the Earth is made from: about 230 MB, all under CC BY 4.0.

The heights of land and depths of the sea for the last 540 million years are the PaleoDEMs of
Scotese and Wright 2018, with the plates that go with them (Scotese 2016, in Kocsis and Scotese
2021). Where the continents were before that, back to 1.8 billion years ago, is from Cao et al.
2024, who did not try to say where their coasts were.
"""
import zipfile

from common import DATA, download

FOLDER = DATA / "earth-past"
FILES = {
    "maps.zip": "5460860/files/Scotese_Wright_2018_Maps_1-88_6minX6min_PaleoDEMS_nc.zip",
    "plates.zip": "7994000/files/paleomap_global_plate_model_v3.zip",
    "older-plates.zip": "13628813/files/1.8Ga_model_GSF.zip",
}


def main():
    for name, file in FILES.items():
        archive = download(f"https://zenodo.org/api/records/{file}/content", FOLDER / name)
        # The maps are read from inside their archive.
        if name != "maps.zip":
            with zipfile.ZipFile(archive) as files:
                files.extractall(FOLDER / name.removesuffix(".zip"))
    print(f"In {FOLDER}")


if __name__ == "__main__":
    main()
