#!/usr/bin/env python3
"""Build data/toilets.rec from the National Public Toilet Map.

Get the newest CSV from https://data.gov.au/dataset/national-public-toilet-map
then run:

  python3 tools/import_toilets.py toiletmapexport_XXXX.csv
  python3 tools/import_toilets.py https://data.gov.au/.../toiletmapexport_XXXX.csv

Only standard library is needed.
"""
import argparse
import csv
import datetime
import io
import os
import sys
import urllib.request

DEFAULT_BBOX = (-37.865, 144.895, -37.770, 145.010)  # south, west, north, east
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "toilets.rec")

HEADER = """\
# Public toilets in inner Melbourne.
#
# GENERATED FILE: don't edit by hand. Re-run:
#   python3 tools/import_toilets.py <National Public Toilet Map CSV>
# To fix a wrong entry, report it at toiletmap.gov.au (use the Url field).
#
# Source: National Public Toilet Map, Australian Government (data.gov.au),
# CC BY 3.0 AU. Imported {today} from {src}

%rec: Toilet
%key: Id
%mandatory: Id Name Lat Lon
%type: Lat real
%type: Lon real
%type: Accessible,DrinkingWater,BabyChange,PaymentRequired,KeyRequired enum yes no
"""


def yes(v):
    return "yes" if str(v).strip().lower() == "true" else "no"


def clean(v):
    return " ".join(str(v or "").split())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv", help="toilet map CSV export (path or URL)")
    ap.add_argument("--bbox", type=float, nargs=4, metavar=("S", "W", "N", "E"), default=DEFAULT_BBOX)
    ap.add_argument("-o", "--out", default=OUT)
    args = ap.parse_args()

    if args.csv.startswith("http"):
        req = urllib.request.Request(args.csv, headers={"User-Agent": "gig-workers-hub-map importer"})
        text = urllib.request.urlopen(req, timeout=300).read().decode("utf-8-sig", "replace")
    else:
        text = open(args.csv, encoding="utf-8-sig", errors="replace").read()

    s, w, n, e = args.bbox
    rows = []
    for r in csv.DictReader(io.StringIO(text)):
        try:
            lat, lon = float(r["Latitude"]), float(r["Longitude"])
        except (TypeError, ValueError):
            continue
        if s <= lat <= n and w <= lon <= e:
            rows.append((lat, lon, r))
    rows.sort(key=lambda t: int(t[2]["FacilityID"]))

    out = [HEADER.format(today=datetime.date.today().isoformat(), src=os.path.basename(args.csv))]
    for lat, lon, r in rows:
        address = ", ".join(x for x in (clean(r["Address1"]), clean(r["Town"])) if x)
        fields = [
            ("Id", f"ntm-{r['FacilityID']}"),
            ("Name", clean(r["Name"]) or "Public toilet"),
            ("Address", address),
            ("Lat", f"{lat:.5f}"),
            ("Lon", f"{lon:.5f}"),
            ("Type", clean(r["FacilityType"])),
            ("Hours", clean(r["OpeningHours"]).removeprefix("OPEN: ")),
            ("Accessible", yes(r["Accessible"])),
            ("DrinkingWater", yes(r["DrinkingWater"])),
            ("BabyChange", yes(r["BabyChange"])),
            ("PaymentRequired", yes(r["PaymentRequired"])),
            ("KeyRequired", yes(r["KeyRequired"])),
            ("Url", clean(r["URL"])),
        ]
        out.append("\n".join(f"{k}: {v}" for k, v in fields if v) + "\n")

    with open(args.out, "w") as f:
        f.write("\n".join(out))
    print(f"{args.out}: {len(rows)} toilets", file=sys.stderr)


if __name__ == "__main__":
    main()
