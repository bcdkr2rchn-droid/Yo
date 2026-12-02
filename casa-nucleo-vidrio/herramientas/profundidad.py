# Profundidad relativa (Depth Anything V2 base, ONNX) de cada escena. Guarda disparidad normalizada 16 bits.
import sys, numpy as np, onnxruntime as ort
from PIL import Image
import os
M = os.path.join(os.environ.get('MODELOS', 'modelos'), 'da_base.onnx')   # onnx-community/depth-anything-v2-base, onnx/model.onnx
so = ort.SessionOptions(); so.intra_op_num_threads = 4
s = ort.InferenceSession(M, so, providers=['CPUExecutionProvider'])
nombre = s.get_inputs()[0].name
for ruta, sal in zip(sys.argv[1::2], sys.argv[2::2]):
    im = Image.open(ruta).convert('RGB'); W, H = im.size
    h = 1246; w = int(round(W * h / H / 14)) * 14       # 700 x 1246, múltiplos de 14
    x = np.asarray(im.resize((w, h), Image.BICUBIC), np.float32) / 255.0
    x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    x = x.transpose(2, 0, 1)[None].astype(np.float32)
    d = s.run(None, {nombre: x})[0][0]
    d = np.asarray(Image.fromarray(d.astype(np.float32)).resize((W, H), Image.BICUBIC))
    lo, hi = np.percentile(d, 0.5), np.percentile(d, 99.5)
    n = np.clip((d - lo) / (hi - lo), 0, 1)
    Image.fromarray((n * 65535).astype(np.uint16)).save(sal)
    print(sal, d.min(), d.max(), lo, hi)
