"""
Builds every weapon store in `src/sim/weapons/catalog.ts` into `public/stores/<id>.glb`.

    /Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 -P tools/models/stores/build.py -- [ids...] [--previews DIR]
"""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bombs  # noqa: E402
import kit  # noqa: E402
import missiles  # noqa: E402
import pods  # noqa: E402
import tanks  # noqa: E402

arguments = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
previews = None
if "--previews" in arguments:
    at = arguments.index("--previews")
    previews = arguments[at + 1]
    del arguments[at : at + 2]

builders = {**missiles.BUILDERS, **bombs.BUILDERS, **pods.BUILDERS, **tanks.BUILDERS}
catalogue = kit.catalogue()
missing = sorted(set(arguments or catalogue) - set(builders))
if missing:
    raise SystemExit(f"No model for {missing}")

out = os.path.join(kit.REPO, "public", "stores")
os.makedirs(out, exist_ok=True)
manifest_path = os.path.join(out, "manifest.json")
manifest = json.load(open(manifest_path))["stores"] if os.path.exists(manifest_path) and arguments else {}

for store_id in arguments or list(catalogue):
    entry = catalogue[store_id]
    store, colours = builders[store_id](entry)
    obj = kit.assemble(store, colours)
    report = kit.measure(obj, store)
    path = os.path.join(out, f"{store_id}.glb")
    kit.export(obj, path)
    report["bytes"] = os.path.getsize(path)
    manifest[store_id] = {"name": entry["name"], "kind": entry["kind"], "catalogue": {k: entry[k] for k in ("lengthM", "diameterM", "spanM")}, **report}
    print("STORE", store_id, json.dumps(report))
    bad = {k: v for k, v in report["check"].items() if (v != 1 if k == "components" else v)}
    if bad:
        print("WARN", store_id, bad)
    if previews:
        os.makedirs(previews, exist_ok=True)
        kit.render_previews(obj, previews, store_id)

ordered = {k: manifest[k] for k in catalogue if k in manifest}
with open(manifest_path, "w") as handle:
    convention = "Metres. Nose +z, up +y, left +x. Origin on the long axis midway between the outer lugs; lugTopY is the lug line."
    json.dump({"convention": convention, "stores": ordered}, handle, indent=2)
    handle.write("\n")
