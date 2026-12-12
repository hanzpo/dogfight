"""Repack the selected paint sheets into the editable Blender file."""
from pathlib import Path
import sys
import bpy

root = Path(__file__).resolve().parents[3]
selected = set(sys.argv[sys.argv.index("--") + 1:]) if "--" in sys.argv else set()
jets = {g.name for g in bpy.context.scene.collection.children if not g.name.startswith("REF")}
if selected - jets:
    raise ValueError(f"Unknown aircraft: {sorted(selected - jets)}")
for jet in sorted(selected or jets):
    path = root / "artifacts" / "studio" / "paint" / f"{jet}.jpg"
    if not path.is_file():
        raise FileNotFoundError(path)
    img = bpy.data.images[jet + " livery"]
    if img.packed_file:
        img.unpack(method="REMOVE")
    img.filepath = str(path)
    img.reload()
    img.pack()
    print("Packed", jet, img.size[:])
bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True, relative_remap=True)

