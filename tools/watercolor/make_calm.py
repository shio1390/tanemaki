"""Calmer, thinner watercolor frames for input-heavy screens, and a soft wash for framed buttons."""
import numpy as np
import make_textures as mt

def calm_frame(w, h, inset, radius, thick, c1, c2, strength=1.0):
    d = mt.rounded_rect_sdf(h, w, inset, radius)
    d = d + (mt.fbm(h, w, 160) - 0.5) * thick * 0.35 + (mt.fbm(h, w, 30) - 0.5) * thick * 0.08
    inner = -thick * (0.85 + 0.35 * mt.fbm(h, w, 180))
    soft = np.clip(-d / 1.4, 0, 1) * np.clip((d - inner) / 1.8, 0, 1)
    density = 0.22 + 0.20 * mt.fbm(h, w, 60)
    rim = 0.55 * np.exp(-np.abs(d) / (thick * 0.12)) + 0.25 * np.exp(-np.abs(d - inner) / (thick * 0.12))
    gran = 0.88 + 0.24 * mt.noise(h, w, 2.2)
    alpha = soft * (density + rim) * gran * strength
    return mt.to_image(mt.mix_color(h, w, c1, c2, 90), alpha, blur=0.5)

def soft_rect(w, h, inset, radius, c1, c2):
    d = mt.rounded_rect_sdf(h, w, inset, radius)
    d = d + (mt.fbm(h, w, 120) - 0.5) * 6
    body = np.clip(-d / 1.4, 0, 1)
    density = 0.20 + 0.14 * mt.fbm(h, w, 70)
    gran = 0.90 + 0.20 * mt.noise(h, w, 2.0)
    return mt.to_image(mt.mix_color(h, w, c1, c2, 80), body * density * gran, blur=0.6)

SAGE, SAGE2 = (118, 146, 104), (160, 172, 108)
calm_frame(600, 600, 12, 60, 16, SAGE, SAGE2).save("calm_frame.webp", quality=88, method=6)
calm_frame(600, 600, 12, 60, 14, SAGE, SAGE2, strength=0.55).save("calm_frame_light.webp", quality=88, method=6)
soft_rect(960, 150, 14, 40, (96, 140, 80), (150, 176, 96)).save("soft_rect.webp", quality=88, method=6)
print("ok")
