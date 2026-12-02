# Separa una escena en capas por profundidad: frente (hojas, muebles cercanos) con su alfa, y fondo con lo
# que el frente tapaba relleno (LaMa). Guarda RGBA y profundidad de cada capa.
import sys, json, numpy as np, cv2, onnxruntime as ort
from PIL import Image
from pymatting import estimate_alpha_cf, estimate_foreground_ml

import os
D = os.environ.get('TRABAJO', '.') + '/'   # carpetas: src/ (fotos), prof/ (profundidad), out/ (capas); modelos/lama.onnx (Carve/LaMa-ONNX)
so = ort.SessionOptions(); so.intra_op_num_threads = 4
lama = ort.InferenceSession(os.path.join(os.environ.get('MODELOS', D + 'modelos'), 'lama.onnx'), so, providers=['CPUExecutionProvider'])

def rellena(img, mask):
    """img uint8 HxWx3, mask bool HxW → img con el hueco relleno (LaMa en cuadrados de 512 con solape)."""
    H, W = mask.shape; out = img.astype(np.float32).copy(); peso = np.zeros((H, W), np.float32); acum = np.zeros((H, W, 3), np.float32)
    lado = W; ys = list(range(0, H - lado + 1, lado // 2)) + [H - lado]
    for y0 in sorted(set(ys)):
        m = mask[y0:y0 + lado]
        if m.sum() < 20: continue
        im = cv2.resize(img[y0:y0 + lado], (512, 512), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
        mk = (cv2.resize(m.astype(np.uint8), (512, 512), interpolation=cv2.INTER_NEAREST) > 0).astype(np.float32)
        mk = cv2.dilate(mk, np.ones((5, 5), np.uint8))
        r = lama.run(None, {'image': im.transpose(2, 0, 1)[None], 'mask': mk[None, None]})[0][0].transpose(1, 2, 0)
        if r.max() <= 1.5: r = r * 255
        r = cv2.resize(r, (lado, lado), interpolation=cv2.INTER_CUBIC)
        w = np.ones((lado, lado), np.float32)
        t = lado // 6; rampa = np.linspace(0, 1, t)
        if y0 > 0: w[:t] *= rampa[:, None]
        if y0 + lado < H: w[-t:] *= rampa[::-1][:, None]
        acum[y0:y0 + lado] += r * w[..., None]; peso[y0:y0 + lado] += w
    ok = peso > 0
    rel = np.where(ok[..., None], acum / np.maximum(peso, 1e-6)[..., None], out)
    a = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.5)[..., None]
    return np.clip(out * (1 - a) + rel * a, 0, 255).astype(np.uint8)

def hoja_color(img):
    hsv = cv2.cvtColor(img, cv2.COLOR_RGB2HSV).astype(np.float32)
    h, sat, v = hsv[..., 0] * 2, hsv[..., 1] / 255, hsv[..., 2] / 255
    vino = ((h > 300) | (h < 20)) & (sat > 0.35) & (v < 0.75)
    verde = (h > 50) & (h < 170) & (sat > 0.2) & (v < 0.7)
    return vino | verde

def procesa(nombre, k_fondo, delta, reglas=()):
    img = np.asarray(Image.open(D + f'src/{nombre}.png').convert('RGB'))
    d = np.asarray(Image.open(D + f'prof/{nombre}.png'), np.float32) / 65535
    H, W = d.shape
    # fondo estimado: apertura morfológica (quita lo delgado y cercano: hojas, muebles)
    ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_fondo, k_fondo))
    fondo_d = cv2.morphologyEx(d, cv2.MORPH_OPEN, ker)
    fondo_d = cv2.GaussianBlur(fondo_d, (0, 0), k_fondo / 6)
    fondo_d = np.minimum(fondo_d, d)
    frente = np.zeros((H, W), bool)
    col = hoja_color(img)
    for r in reglas:
        x0, y0, x1, y1 = [int(v * (W if i % 2 == 0 else H)) for i, v in enumerate(r['rect'])]
        zona = np.zeros((H, W), bool); zona[y0:y1, x0:x1] = True
        if r['tipo'] == 'prof': m = (d - fondo_d) > r.get('delta', delta)
        elif r['tipo'] == 'cerca': m = d > r['umbral']
        else: m = col & (d > r.get('umbral', 0))
        frente |= zona & m
    frente = cv2.morphologyEx(frente.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    # quita islas pequeñas
    n, lab, st, _ = cv2.connectedComponentsWithStats(frente, 8)
    keep = np.zeros(n, bool); keep[1:] = st[1:, cv2.CC_STAT_AREA] > 900
    frente = keep[lab]
    # alfa fino con matting en un trimapa
    sure = cv2.erode(frente.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    maybe = cv2.dilate(frente.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    tri = np.where(sure, 1.0, np.where(maybe, 0.5, 0.0))
    esc = 0.5
    im_s = cv2.resize(img, None, fx=esc, fy=esc, interpolation=cv2.INTER_AREA).astype(np.float64) / 255
    tri_s = cv2.resize(tri, (im_s.shape[1], im_s.shape[0]), interpolation=cv2.INTER_NEAREST)
    alfa = estimate_alpha_cf(im_s, tri_s)
    alfa = np.clip(cv2.resize(alfa, (W, H), interpolation=cv2.INTER_LINEAR), 0, 1)
    alfa = np.where(sure, 1.0, np.where(maybe, alfa, 0.0))
    fg = estimate_foreground_ml(img.astype(np.float64) / 255, alfa) if False else img.astype(np.float64) / 255
    # fondo: rellena lo que tapaba el frente
    hueco = cv2.dilate((alfa > 0.02).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    fondo = rellena(img, hueco)
    d_fondo = np.where(hueco, fondo_d, d)
    d_fondo = cv2.GaussianBlur(d_fondo, (0, 0), 2)
    # profundidad del frente: la suya, extendida hacia afuera para que el borde no se estire
    d_frente = np.where(frente, d, 0)
    for _ in range(6):
        g = cv2.dilate(d_frente, np.ones((5, 5), np.uint8)); d_frente = np.where(d_frente > 0, d_frente, g)
    d_frente = np.where(d_frente > 0, d_frente, fondo_d)
    Image.fromarray(fondo).save(D + f'out/{nombre}_fondo.png')
    Image.fromarray(np.dstack([(fg * 255).astype(np.uint8), (alfa * 255).astype(np.uint8)])).save(D + f'out/{nombre}_frente.png')
    Image.fromarray((np.clip(d_fondo, 0, 1) * 255).astype(np.uint8)).resize((W // 2, H // 2), Image.BILINEAR).save(D + f'out/{nombre}_fondo_d.png')
    Image.fromarray((np.clip(d_frente, 0, 1) * 255).astype(np.uint8)).resize((W // 2, H // 2), Image.BILINEAR).save(D + f'out/{nombre}_frente_d.png')
    Image.fromarray((frente * 255).astype(np.uint8)).save(D + f'out/{nombre}_mascara.png')
    print(nombre, 'frente %', round(frente.mean() * 100, 1))

import os; os.makedirs(D + 'out', exist_ok=True)
cfg = json.loads(sys.argv[1])
for n, c in cfg.items(): procesa(n, c['k'], c['delta'], c.get('reglas', ()))
