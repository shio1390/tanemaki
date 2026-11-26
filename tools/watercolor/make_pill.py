"""Watercolor wash shaped like a pill (for wide buttons)."""
import numpy as np
import make_textures as mt

def pill(w, h, inset, radius, c1, c2, strength=1.0):
    d = mt.rounded_rect_sdf(h, w, inset, radius)
    d = d + (mt.fbm(h, w, 90) - 0.5) * 16 + (mt.fbm(h, w, 18) - 0.5) * 3
    body = np.clip(-d / 1.6, 0, 1)
    density = 0.72 + 0.22 * mt.fbm(h, w, 60)
    rim = 0.30 * np.exp(-np.abs(d) / 3.0)
    gran = 0.90 + 0.20 * mt.noise(h, w, 2.0)
    alpha = body * (density + rim) * gran * strength
    rgb = mt.mix_color(h, w, c1, c2, 70)
    return mt.to_image(rgb, alpha, blur=0.6)

pill(960, 200, 10, 90, (56, 88, 50), (86, 118, 58)).save("wash_pill.webp", quality=88, method=6)
print("ok")
