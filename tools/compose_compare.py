# -*- coding: utf-8 -*-
"""把我们的无头截图与原站同状态截图并排合成，供 W-001r 报告引用。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / 'docs' / 'reviews'
FONT = ImageFont.truetype(r'C:\Windows\Fonts\msyh.ttc', 22)
HEADER = 48

PAIRS = [
    ('W-001r-compare-default.png', '默认主题全景（同一 12 词表）',
     'W-001r-shot-ours-default.png', 'W-001r-shot-origin-default.png'),
    ('W-001r-compare-advanced.png', '展开高级参数面板',
     'W-001r-shot-ours-advanced.png', 'W-001r-shot-origin-advanced.png'),
    ('W-001r-compare-stars-wave.png', '星空 + 波浪边框渲染帧（海浪律动主题）',
     'W-001r-shot-ours-stars-wave.png', 'W-001r-shot-origin-stars-wave.png'),
    ('W-001r-compare-export.png', '离线导出播放帧（原站导出需登录，右侧为原站播放帧参考）',
     'W-001r-shot-ours-export-playing.png', 'W-001r-shot-origin-stars-wave.png'),
]

for out_name, title, left_name, right_name in PAIRS:
    left = Image.open(SHOTS / left_name).convert('RGB')
    right = Image.open(SHOTS / right_name).convert('RGB')
    w, h = left.width, left.height
    canvas = Image.new('RGB', (w * 2, h + HEADER), 'white')
    canvas.paste(left, (0, HEADER))
    canvas.paste(right, (w, HEADER))
    d = ImageDraw.Draw(canvas)
    d.rectangle((0, 0, canvas.width, HEADER), fill=(240, 243, 250))
    d.text((16, 10), '我们：' + title, font=FONT, fill=(30, 35, 50))
    d.text((w + 16, 10), '原站：' + title, font=FONT, fill=(30, 35, 50))
    d.line((w, 0, w, canvas.height), fill=(120, 130, 150), width=2)
    canvas.save(SHOTS / out_name)
    print(f'{out_name}: {canvas.width}x{canvas.height}')
