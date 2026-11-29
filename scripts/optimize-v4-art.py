"""按风景和家具预算压缩生成原图，保留透明通道并输出可离线加载的 WebP。"""
import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]
# 原图保留在项目 artifacts 中，发布目录只接收压缩后的素材。
for group in ['scenery', 'furniture']:
    rows = json.loads((ROOT / ('artifacts/v4/' + group + '-source-manifest.json')).read_text())
    output = ROOT / ('dist/assets/scenery/riverside' if group == 'scenery' else 'dist/assets/hd2d')
    for row in rows:
        source = ROOT / ('artifacts/v4/baseline/' + row['name'] + '.png')
        width, height = row.get('w', 512), row.get('h', 512)
        budgets = {'pano-day': 65000, 'pano-night': 55000, 'yard-ground': 65000, 'wood-fence-flowers': 18000}
        budget = budgets.get(row['name'], 26000 if group == 'scenery' else 25000)
        subprocess.run(['cwebp', '-quiet', '-resize', str(width), str(height), '-alpha_q', '35',
                        '-size', str(budget), '-pass', '8', str(source), '-o', str(output / (row['name'] + '.webp'))], check=True)
    total = sum((output / (row['name'] + '.webp')).stat().st_size for row in rows)
    print(group + ': ' + str(total) + ' bytes')
    if total > (350000 if group == 'scenery' else 280000):
        raise SystemExit(group + ' exceeds asset budget')
