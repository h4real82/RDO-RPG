"""Embed a TextureCraft palette into a GLB without re-exporting its rig."""
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

FLOAT = 5126
SIZES = {5121: "u1", 5123: "<u2", 5125: "<u4", FLOAT: "<f4"}


class Model:
    def __init__(self, path):
        data = path.read_bytes()
        magic, version, length, size, kind = struct.unpack_from("<5I", data)
        if (magic, version, length, kind) != (0x46546C67, 2, len(data), 0x4E4F534A):
            raise ValueError(f"Invalid GLB: {path}")
        self.doc = json.loads(data[20:20 + size])
        binary_size, binary_kind = struct.unpack_from("<2I", data, 20 + size)
        if binary_kind != 0x004E4942 or 28 + size + binary_size != len(data):
            raise ValueError(f"Invalid GLB binary chunk: {path}")
        self.bin = bytearray(data[28 + size:])
        self.doc.setdefault("materials", [])
        self.doc.setdefault("textures", [])
        self.doc.setdefault("images", [])
        self.doc.setdefault("accessors", [])

    def accessor(self, index):
        entry = self.doc["accessors"][index]
        view = self.doc["bufferViews"][entry["bufferView"]]
        components = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[entry["type"]]
        dtype = np.dtype(SIZES[entry["componentType"]])
        stride = view.get("byteStride", dtype.itemsize * components)
        return np.ndarray(
            (entry["count"], components), dtype=dtype, buffer=self.bin,
            offset=view.get("byteOffset", 0) + entry.get("byteOffset", 0),
            strides=(stride, dtype.itemsize),
        ).copy()

    def add_view(self, payload):
        self.bin.extend(bytes(-len(self.bin) % 4))
        index = len(self.doc["bufferViews"])
        self.doc["bufferViews"].append({"buffer": 0, "byteOffset": len(self.bin), "byteLength": len(payload)})
        self.bin.extend(payload)
        return index

    def add_uv(self, uv):
        index = len(self.doc["accessors"])
        self.doc["accessors"].append({
            "bufferView": self.add_view(uv.astype("<f4").tobytes()),
            "componentType": FLOAT, "count": len(uv), "type": "VEC2",
        })
        return index

    def get_image(self, texture_index):
        texture = self.doc["textures"][texture_index]
        index = texture.get("source")
        if index is None:
            index = texture.get("extensions", {}).get("EXT_texture_webp", {}).get("source")
        image = self.doc["images"][index]
        view = self.doc["bufferViews"][image["bufferView"]]
        offset = view.get("byteOffset", 0)
        return Image.open(io.BytesIO(self.bin[offset:offset + view["byteLength"]])).convert("RGBA")

    def add_image(self, image):
        stream = io.BytesIO()
        image.save(stream, format="PNG", optimize=False)
        index = len(self.doc["images"])
        self.doc["images"].append({"bufferView": self.add_view(stream.getvalue()), "mimeType": "image/png"})
        return index

    def portable_textures(self):
        converted = set()
        for index, texture in enumerate(self.doc["textures"]):
            extensions = texture.get("extensions", {})
            webp = extensions.get("EXT_texture_webp")
            if not webp:
                continue
            source = webp["source"]
            if source not in converted:
                original_source = texture.pop("source", None)
                try:
                    self.add_image(self.get_image(index))
                    self.doc["images"][source] = self.doc["images"].pop()
                    converted.add(source)
                finally:
                    if original_source is not None:
                        texture["source"] = original_source
            texture["source"] = source
            del extensions["EXT_texture_webp"]
            if not extensions:
                texture.pop("extensions", None)
        for key in ("extensionsRequired", "extensionsUsed"):
            if key in self.doc:
                self.doc[key] = [extension for extension in self.doc[key] if extension != "EXT_texture_webp"]
                if not self.doc[key]:
                    del self.doc[key]

    def write(self, path):
        self.doc["buffers"][0]["byteLength"] = len(self.bin)
        data = json.dumps(self.doc, separators=(",", ":"), allow_nan=False).encode()
        data += b" " * (-len(data) % 4)
        binary = self.bin + bytes(-len(self.bin) % 4)
        header = struct.pack("<5I", 0x46546C67, 2, 28 + len(data) + len(binary), len(data), 0x4E4F534A)
        path.write_bytes(header + data + struct.pack("<2I", len(binary), 0x004E4942) + binary)


def clothing_mask(model, refs, shape):
    mask = Image.new("L", shape)
    draw = ImageDraw.Draw(mask)
    for primitive, uv_channel in refs:
        attrs = primitive["attributes"]
        if uv_channel not in attrs or primitive.get("mode", 4) != 4:
            continue
        uv = model.accessor(attrs[uv_channel])
        positions = model.accessor(attrs["POSITION"])
        height = positions[:, 1]
        span = np.ptp(height)
        if span <= 0:
            continue
        indices = model.accessor(primitive["indices"]).reshape(-1) if "indices" in primitive else np.arange(len(uv))
        triangles = indices.reshape(-1, 3)
        normalized = (height - np.min(height)) / span
        centers = normalized[triangles].mean(axis=1)
        chosen = triangles[(centers >= 0.24) & (centers <= 0.69)]
        for triangle in uv[chosen]:
            if np.all(np.isfinite(triangle)) and np.ptp(triangle, axis=0).max() < 0.60:
                draw.polygon([tuple(pt * (np.asarray(shape) - 1)) for pt in triangle], fill=255)
    return mask.filter(ImageFilter.GaussianBlur(radius=1.5))


def tint(source, mask, palette):
    source.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
    mask = mask.resize(source.size, Image.Resampling.LANCZOS)
    texture = palette.resize(source.size, Image.Resampling.BILINEAR)
    rgba = np.asarray(source, dtype=np.float32) / 255
    rgb = rgba[:, :, :3]
    target = np.asarray(texture, dtype=np.float32) / 255
    luminance = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    # Keep shading and let the palette distinguish the outfit in the game camera.
    shade = (0.32 + luminance * 1.15)[..., None]
    weight = (np.asarray(mask, dtype=np.float32) / 255 * 0.84)[..., None]
    colored = rgb * (1 - weight) + np.clip(target * shade, 0, 1) * weight
    return Image.fromarray(np.rint(np.concatenate([colored, rgba[:, :, 3:]], axis=2) * 255).astype(np.uint8))


def main(source, texture, output):
    model = Model(source)
    palette = Image.open(texture).convert("RGB")
    groups = {}
    for mesh in model.doc["meshes"]:
        for primitive in mesh["primitives"]:
            groups.setdefault(primitive.get("material"), []).append(primitive)
    changed_pixels = 0
    for material_index, primitives in groups.items():
        if material_index is None:
            material_index = len(model.doc["materials"])
            model.doc["materials"].append({})
            for primitive in primitives:
                primitive["material"] = material_index
        material = model.doc["materials"][material_index]
        pbr = material.setdefault("pbrMetallicRoughness", {})
        base = pbr.get("baseColorTexture")
        if base:
            original = model.get_image(base["index"])
            channel = f"TEXCOORD_{base.get('texCoord', 0)}"
            original.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
            mask = clothing_mask(model, [(primitive, channel) for primitive in primitives], original.size)
            changed_pixels += int(np.count_nonzero(np.asarray(mask) > 127))
            if not mask.getbbox():
                continue
            image = tint(original, mask, palette)
            copied = {"source": model.add_image(image)}
            original_texture = model.doc["textures"][base["index"]]
            if "sampler" in original_texture:
                copied["sampler"] = original_texture["sampler"]
            base["index"] = len(model.doc["textures"])
            model.doc["textures"].append(copied)
        else:
            for primitive in primitives:
                attrs = primitive["attributes"]
                if "TEXCOORD_0" in attrs:
                    continue
                xy = model.accessor(attrs["POSITION"])[:, :2]
                uv = (xy - xy.min(axis=0)) / np.maximum(np.ptp(xy, axis=0), 1e-8)
                attrs["TEXCOORD_0"] = model.add_uv(uv)
            pbr["baseColorTexture"] = {"index": len(model.doc["textures"])}
            model.doc["textures"].append({"source": model.add_image(palette)})
            pbr["metallicFactor"] = 0
            pbr["roughnessFactor"] = 0.85
            changed_pixels += palette.width * palette.height
    if not changed_pixels:
        raise ValueError(f"No valid recoloring area: {source}")
    model.portable_textures()
    model.write(output)
    print(json.dumps({"changedPixels": changed_pixels}))


if __name__ == "__main__":
    if sys.argv[1] == "--portable":
        model = Model(Path(sys.argv[2]))
        model.portable_textures()
        model.write(Path(sys.argv[3]))
    else:
        main(*(Path(arg) for arg in sys.argv[1:]))
