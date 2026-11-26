"""Generate watercolor-like textures (frames and washes) as transparent WebP files."""
import numpy as np
from PIL import Image, ImageFilter

rng = np.random.default_rng(7)


def noise(h, w, cells):
    """Smooth value noise: random grid upsampled with bicubic."""
    gh, gw = max(2, int(h / cells)), max(2, int(w / cells))
    g = rng.random((gh, gw)).astype(np.float32)
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
    return np.asarray(im, dtype=np.float32) / 255.0


def fbm(h, w, base, octaves=4):
    total = np.zeros((h, w), np.float32)
    amp, norm, cells = 1.0, 0.0, base
    for _ in range(octaves):
        total += amp * noise(h, w, cells)
        norm += amp
        amp *= 0.5
        cells = max(2, cells / 2)
    return total / norm


def mix_color(h, w, c1, c2, scale):
    t = fbm(h, w, scale)[..., None]
    c1 = np.array(c1, np.float32)
    c2 = np.array(c2, np.float32)
    return c1 * (1 - t) + c2 * t


def to_image(rgb, alpha, blur=0.8):
    a = np.clip(alpha, 0, 1)
    arr = np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8)
    im = Image.fromarray(arr, "RGBA")
    return im.filter(ImageFilter.GaussianBlur(blur)) if blur else im


def rounded_rect_sdf(h, w, inset, radius):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    cx, cy = (w - 1) / 2, (h - 1) / 2
    hx, hy = w / 2 - inset, h / 2 - inset
    qx = np.abs(x - cx) - (hx - radius)
    qy = np.abs(y - cy) - (hy - radius)
    outside = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0))
    inside = np.minimum(np.maximum(qx, qy), 0)
    return outside + inside - radius


def frame(w, h, inset, radius, thick, c1, c2, strength=1.0):
    d = rounded_rect_sdf(h, w, inset, radius)
    d = d + (fbm(h, w, 110) - 0.5) * thick * 0.9 + (fbm(h, w, 22) - 0.5) * thick * 0.18
    inner = -thick * (0.55 + 0.9 * fbm(h, w, 130))
    soft = np.clip(-d / 1.6, 0, 1) * np.clip((d - inner) / 2.2, 0, 1)
    density = 0.16 + 0.26 * fbm(h, w, 45)
    rim_out = 0.62 * np.exp(-np.abs(d) / (thick * 0.09))
    rim_in = 0.30 * np.exp(-np.abs(d - inner) / (thick * 0.08))
    gran = 0.85 + 0.30 * noise(h, w, 2.2)
    alpha = soft * (density + rim_out + rim_in) * gran * strength
    rgb = mix_color(h, w, c1, c2, 80)
    return to_image(rgb, alpha, blur=0.6)


def blob(size, radius_frac, c1, c2, wobble=0.10, strength=1.0, ring=False, ring_thick=0.16):
    h = w = size
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.hypot(x - (w - 1) / 2, y - (h - 1) / 2)
    R = size / 2 * radius_frac
    d = r - R + (fbm(h, w, size / 6) - 0.5) * R * wobble * 2 + (fbm(h, w, size / 30) - 0.5) * R * 0.05
    if ring:
        inner = -R * ring_thick * (0.8 + 0.5 * fbm(h, w, size / 8))
        body = np.clip(-d / 1.5, 0, 1) * np.clip((d - inner) / (R * ring_thick * 0.6), 0, 1)
        density = 0.32 + 0.25 * fbm(h, w, size / 10)
    else:
        body = np.clip(-d / 1.5, 0, 1)
        density = 0.55 + 0.30 * fbm(h, w, size / 8)
    rim = 0.40 * np.exp(-np.abs(d) / (R * 0.06))
    gran = 0.82 + 0.36 * noise(h, w, 2.0)
    alpha = body * (density + rim) * gran * strength
    rgb = mix_color(h, w, c1, c2, size / 5)
    return to_image(rgb, alpha, blur=0.7)


SAGE = (118, 146, 104)
SAGE2 = (160, 172, 108)
DEEP = (70, 104, 62)
DEEP2 = (108, 140, 70)

out = "./"
frame(600, 600, 12, 70, 26, SAGE, SAGE2).save(out + "tile_frame.webp", quality=88, method=6)
frame(600, 600, 12, 70, 24, SAGE, SAGE2, strength=0.55).save(out + "tile_frame_light.webp", quality=88, method=6)
frame(1440, 240, 10, 50, 18, SAGE, SAGE2).save(out + "row_frame.webp", quality=88, method=6)
blob(240, 0.86, DEEP, DEEP2).save(out + "wash_circle.webp", quality=88, method=6)
blob(240, 0.86, DEEP, DEEP2, ring=True).save(out + "wash_ring.webp", quality=88, method=6)
print("ok")
