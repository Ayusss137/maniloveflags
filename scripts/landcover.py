"""Colour basemap ("Google-style" natural colours) for the world map.

Source: Natural Earth II 1:50m land cover + shaded relief raster (public domain).
The equirectangular raster is reprojected into d3.geoNaturalEarth1's raw
coordinate space, coastlines are re-masked with the same country polygons the
map draws (so land/sea edges line up with the vector layer), lakes and oceans
are painted in a flat map blue, and colours are graded toward a lighter,
flatter web-map palette.

Output: public/geo/basemap/landcover-{2400,6000}.jpg covering the full
NE1 sphere bounding box [-XMAX, XMAX] x [-YMAX, YMAX].
"""
import json, math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
Image.MAX_IMAGE_PIXELS = None

SRC = 'raw/ne2/NE2_50M_SR/NE2_50M_SR.tif'
OUT = 'public/geo/basemap'
os.makedirs(OUT, exist_ok=True)

SEA = np.array([170, 211, 242], np.float32)      # web-map water blue
PAPER = np.array([247, 245, 240], np.float32)    # light land base


def fwd(lam, phi):
    p2 = phi * phi; p4 = p2 * p2
    x = lam * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)))
    y = phi * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))
    return x, y


XMAX = fwd(math.pi, 0.0)[0]
YMAX = fwd(0.0, math.pi / 2)[1]


def inv(x, y):
    phi = y.copy()
    for _ in range(25):
        p2 = phi * phi; p4 = p2 * p2
        f = phi * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4))) - y
        d = 1.007226 + p2 * (0.015085 * 3 + p4 * (-0.044475 * 7 + 0.028874 * 9 * p2 - 0.005916 * 11 * p4))
        phi -= f / d
    p2 = phi * phi; p4 = p2 * p2
    lam = x / (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)))
    return lam, phi


def land_mask(w, h):
    """Rasterise the map's own country polygons (India-POV world) in projected space."""
    m = Image.new('L', (w, h), 0)
    dr = ImageDraw.Draw(m)
    world = json.load(open('raw/world_ind.geojson'))
    def ring(coords):
        pts = []
        for lon, lat in coords:
            X, Y = fwd(math.radians(max(-180, min(180, lon))), math.radians(max(-90, min(90, lat))))
            pts.append(((X / XMAX + 1) / 2 * w, (1 - Y / YMAX) / 2 * h))
        return pts
    for f in world['features']:
        g = f['geometry']
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        for poly in polys:
            dr.polygon(ring(poly[0]), fill=255)
            for hole in poly[1:]:
                dr.polygon(ring(hole), fill=0)
    return m


def build(w):
    h = round(w * YMAX / XMAX)
    print('building', w, 'x', h)
    src = np.asarray(Image.open(SRC).convert('RGB'))
    sh, sw = src.shape[:2]
    water_ref = src[sh // 2 + 10, sw // 2 - 300].astype(np.float32)   # NE2 flat water colour (Gulf of Guinea)
    lmask = np.asarray(land_mask(w, h).filter(ImageFilter.GaussianBlur(0.6)), np.uint8)
    out = np.empty((h, w, 3), np.uint8)
    xs = ((np.arange(w, dtype=np.float32) + 0.5) / w * 2 * XMAX - XMAX)
    STRIP = 256
    for r0 in range(0, h, STRIP):
        r1 = min(h, r0 + STRIP)
        ys = (YMAX - (np.arange(r0, r1, dtype=np.float32) + 0.5) / h * 2 * YMAX)
        X, Y = np.meshgrid(xs, ys)
        lam, phi = inv(X, Y)
        inside = (np.abs(lam) <= math.pi) & (np.abs(phi) <= math.pi / 2)
        col = np.clip(((np.degrees(lam) + 180) / 360 * sw).astype(np.int32), 0, sw - 1)
        row = np.clip(((90 - np.degrees(phi)) / 180 * sh).astype(np.int32), 0, sh - 1)
        img = src[row, col].astype(np.float32)
        wm = Image.fromarray(((np.abs(img - water_ref).sum(-1) < 8) * 255).astype(np.uint8))
        wm = wm.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))     # opening: lakes yes, speckle no
        is_water = np.asarray(wm) > 127
        # grade toward a light web-map palette
        lum = img.mean(-1, keepdims=True)
        img = lum + (img - lum) * 1.7
        img = img * 0.62 + PAPER * 0.38
        img = np.clip(img + np.where(img[..., 1:2] > img[..., 0:1], 4, 0), 0, 255)
        m = (lmask[r0:r1].astype(np.float32) / 255 * (~is_water))[..., None]
        o = img * m + SEA * (1 - m)
        o[~inside] = SEA
        out[r0:r1] = o.astype(np.uint8)
    out = out.astype(np.float32)
    Image.fromarray(out.astype(np.uint8)).save(f'{OUT}/landcover-{w}.jpg', quality=84, optimize=True, progressive=True)
    print('  ->', os.path.getsize(f'{OUT}/landcover-{w}.jpg') // 1024, 'KB')


if __name__ == '__main__':
    os.chdir('/home/user/flag-atlas')
    build(6000)
    big = Image.open(f'{OUT}/landcover-6000.jpg')
    big.resize((2400, round(2400 * YMAX / XMAX)), Image.LANCZOS).save(f'{OUT}/landcover-2400.jpg', quality=84, optimize=True, progressive=True)
    print('  -> 2400:', os.path.getsize(f'{OUT}/landcover-2400.jpg') // 1024, 'KB')
    json.dump({'xmax': XMAX, 'ymax': YMAX, 'sizes': [2400, 6000]}, open(f'{OUT}/meta.json', 'w'))
    print('XMAX', XMAX, 'YMAX', YMAX)
