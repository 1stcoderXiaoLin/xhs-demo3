"""注册表驱动的 v5 等距奶油微缩素材处理与同步管线。

支持：
- python scripts/process-v5-assets.py                全量切图/去背/压缩并同步 JS
- python scripts/process-v5-assets.py --only a,b     仅重切并压缩指定资产（热调参）
- python scripts/process-v5-assets.py --sync-only    仅依据注册表重新生成 JS，不重压图片
"""
import argparse
from collections import deque
import datetime
import json
import pathlib
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[1]
REGISTRY_PATH = ROOT / 'data' / 'v5-assets-registry.json'
RAW_DIR = ROOT / 'artifacts' / 'v5' / 'raw'
OUT_DIR = ROOT / 'dist' / 'assets' / 'v5' / 'items'
META_JS = ROOT / 'dist' / 'assets' / 'v5-sprite-meta.js'
CATALOG_ITEMS_JS = ROOT / 'dist' / 'assets' / 'v5-catalog-items.js'
QA_PNG = ROOT / 'artifacts' / 'v5' / 'qa-sprites.png'

DESPILL_PRESETS = {
    'gentle': {
        'bg_dist': 70,
        'edge_min_rb': 168,
        'edge_max_g': 142,
        'edge_excess': 64,
        'spill_s1': 0.72,
        'spill_s2': 0.48,
        'spill_s3': 0.25,
    },
    'default': {
        'bg_dist': 88,
        'edge_min_rb': 155,
        'edge_max_g': 160,
        'edge_excess': 52,
        'spill_s1': 0.92,
        'spill_s2': 0.72,
        'spill_s3': 0.45,
    },
    'strong': {
        'bg_dist': 102,
        'edge_min_rb': 145,
        'edge_max_g': 170,
        'edge_excess': 40,
        'spill_s1': 1.0,
        'spill_s2': 0.86,
        'spill_s3': 0.62,
    },
}


def sample_bg_color(rgb_img):
    """采样四条边缘中位数得到真实品红背景基准色。"""
    w, h = rgb_img.size
    px = rgb_img.load()
    samples = []
    for x in range(0, w, 4):
        samples.append(px[x, 0])
        samples.append(px[x, h - 1])
    for y in range(0, h, 4):
        samples.append(px[0, y])
        samples.append(px[w - 1, y])
    rs = sorted(p[0] for p in samples)
    gs = sorted(p[1] for p in samples)
    bs = sorted(p[2] for p in samples)
    mid = len(samples) // 2
    return (rs[mid], gs[mid], bs[mid])


def is_bg_pixel(r, g, b, bg, preset):
    dr = r - bg[0]
    dg = g - bg[1]
    db = b - bg[2]
    dist_sq = dr * dr + dg * dg + db * db
    d_lim = preset['bg_dist']
    if dist_sq <= d_lim * d_lim:
        return True
    if (r > preset['edge_min_rb'] and b > preset['edge_min_rb'] - 10
            and g < preset['edge_max_g'] and (min(r, b) - g) > preset['edge_excess']):
        return True
    return False


def is_interior_pure_magenta(r, g, b):
    return r > 180 and b > 175 and g < 110 and (min(r, b) - g) > 95


def has_meaningful_alpha(img):
    if img.mode != 'RGBA':
        return False
    extrema = img.getchannel('A').getextrema()
    return extrema[0] < 16


def remove_magenta_bg(cell_img, preset_name='default'):
    """支持透明图直通（Blender 渲染）与品红四边+孔洞泛洪去背及 3px 溢色净化。"""
    preset = DESPILL_PRESETS.get(preset_name, DESPILL_PRESETS['default'])

    if has_meaningful_alpha(cell_img):
        rgba = cell_img.copy()
    else:
        rgb = cell_img.convert('RGB')
        w, h = rgb.size
        bg = sample_bg_color(rgb)
        src = rgb.load()

        visited = [[False] * w for _ in range(h)]
        is_bg = [[False] * w for _ in range(h)]
        q = deque()

        def try_seed(x, y):
            if not visited[y][x]:
                r, g, b = src[x, y]
                if is_bg_pixel(r, g, b, bg, preset):
                    visited[y][x] = True
                    is_bg[y][x] = True
                    q.append((x, y))

        for x in range(w):
            try_seed(x, 0)
            try_seed(x, h - 1)
        for y in range(h):
            try_seed(0, y)
            try_seed(w - 1, y)

        for y in range(1, h - 1):
            for x in range(1, w - 1):
                if not visited[y][x]:
                    r, g, b = src[x, y]
                    if is_interior_pure_magenta(r, g, b):
                        visited[y][x] = True
                        is_bg[y][x] = True
                        q.append((x, y))

        while q:
            cx, cy = q.popleft()
            for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                    visited[ny][nx] = True
                    r, g, b = src[nx, ny]
                    if is_bg_pixel(r, g, b, bg, preset):
                        is_bg[ny][nx] = True
                        q.append((nx, ny))

        rgba = Image.new('RGBA', (w, h))
        dst = rgba.load()

        bg_dist = [[4] * w for _ in range(h)]
        for y in range(h):
            for x in range(w):
                if is_bg[y][x]:
                    bg_dist[y][x] = 0
                    continue
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1),
                               (x - 1, y - 1), (x + 1, y - 1), (x - 1, y + 1), (x + 1, y + 1)):
                    if 0 <= nx < w and 0 <= ny < h and is_bg[ny][nx]:
                        bg_dist[y][x] = 1
                        break
        for step in (2, 3):
            for y in range(h):
                for x in range(w):
                    if bg_dist[y][x] == 4:
                        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                            if 0 <= nx < w and 0 <= ny < h and bg_dist[ny][nx] == step - 1:
                                bg_dist[y][x] = step
                                break

        for y in range(h):
            for x in range(w):
                if is_bg[y][x]:
                    dst[x, y] = (0, 0, 0, 0)
                    continue
                r, g, b = src[x, y]
                d = bg_dist[y][x]
                if d <= 3:
                    magenta_excess = max(0, min(r, b) - g)
                    if d == 1:
                        if magenta_excess > 18:
                            alpha = max(0, min(255, int(255 * (1.0 - (magenta_excess - 14) / 75.0))))
                        else:
                            alpha = 205
                    elif d == 2 and magenta_excess > 24:
                        alpha = max(90, min(255, int(255 * (1.0 - (magenta_excess - 20) / 110.0))))
                    else:
                        alpha = 255
                    if b > g + 4 and r > g:
                        spill = b - g
                        strength = preset['spill_s1'] if d == 1 else (
                            preset['spill_s2'] if d == 2 else preset['spill_s3']
                        )
                        b = max(0, min(255, int(b - spill * strength)))
                        if magenta_excess > 8:
                            r = max(g, min(255, int(r - magenta_excess * (0.42 if d == 1 else 0.22))))
                    dst[x, y] = (r, g, b, alpha)
                else:
                    dst[x, y] = (r, g, b, 255)

        alpha_ch = rgba.getchannel('A')
        apx = alpha_ch.load()
        seen = [[False] * w for _ in range(h)]
        for y in range(h):
            for x in range(w):
                if apx[x, y] > 16 and not seen[y][x]:
                    comp = []
                    cq = deque([(x, y)])
                    seen[y][x] = True
                    while cq:
                        cx, cy = cq.popleft()
                        comp.append((cx, cy))
                        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                            if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and apx[nx, ny] > 16:
                                seen[ny][nx] = True
                                cq.append((nx, ny))
                    if len(comp) < 40:
                        for px_x, px_y in comp:
                            dst[px_x, px_y] = (0, 0, 0, 0)

    bbox = rgba.getbbox()
    if not bbox:
        raise RuntimeError('Empty foreground after background removal')
    w, h = rgba.size
    pad = 2
    x0 = max(0, bbox[0] - pad)
    y0 = max(0, bbox[1] - pad)
    x1 = min(w, bbox[2] + pad)
    y1 = min(h, bbox[3] + pad)
    fg_ratio = ((bbox[2] - bbox[0]) * (bbox[3] - bbox[1])) / float(max(1, w * h))
    return rgba.crop((x0, y0, x1, y1)), fg_ratio


def inspect_edge_spill(img):
    """统计透明边界外 1px 上仍残存明显品红溢色的像素占比。"""
    rgba = img.convert('RGBA')
    w, h = rgba.size
    px = rgba.load()
    edge_count = 0
    spill_count = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a <= 16:
                continue
            is_edge = False
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if nx < 0 or nx >= w or ny < 0 or ny >= h or px[nx, ny][3] <= 16:
                    is_edge = True
                    break
            if is_edge:
                edge_count += 1
                if r > 150 and b > 145 and (min(r, b) - g) > 36:
                    spill_count += 1
    if edge_count == 0:
        return 0.0
    return spill_count / float(edge_count)


def resize_max_side(img, max_side):
    w, h = img.size
    if max(w, h) <= max_side:
        return img
    if w >= h:
        nw = max_side
        nh = max(1, int(round(h * (max_side / float(w)))))
    else:
        nh = max_side
        nw = max(1, int(round(w * (max_side / float(h)))))
    return img.resize((nw, nh), Image.Resampling.LANCZOS)


def draw_checkerboard(w, h, cell=12):
    img = Image.new('RGB', (w, h), (238, 234, 228))
    draw = ImageDraw.Draw(img)
    for y in range(0, h, cell):
        for x in range(0, w, cell):
            if ((x // cell) + (y // cell)) % 2 == 1:
                draw.rectangle([x, y, min(w, x + cell) - 1, min(h, y + cell) - 1], fill=(220, 215, 207))
    return img


def extract_source_cell(asset, image_cache):
    src = asset.get('source') or {}
    file_name = src.get('file', '')
    if not file_name:
        raise RuntimeError(f"Asset {asset['id']} missing source.file")
    src_path = RAW_DIR / file_name
    if not src_path.exists():
        raise FileNotFoundError(f"Missing raw source image: {src_path}")

    if file_name not in image_cache:
        image_cache[file_name] = Image.open(src_path)
    img = image_cache[file_name]

    kind = src.get('kind', 'single')
    if kind == 'sheet':
        cols = max(1, int(src.get('cols', 1)))
        rows = max(1, int(src.get('rows', 1)))
        idx = int(src.get('cellIndex', 0))
        sw, sh = img.size
        cw = sw // cols
        ch = sh // rows
        r = idx // cols
        c = idx % cols
        box = (c * cw, r * ch, (c + 1) * cw, (r + 1) * ch)
        return img.crop(box)
    return img.copy()


def sync_generated_js(registry):
    """仅把 status=='approved' 且 enabledInBuild==True 的资产同步至游戏离线包脚本。"""
    sprite_meta = {}
    catalog_items = {}
    for asset in registry.get('assets', []):
        if asset.get('status') != 'approved' or not asset.get('enabledInBuild', False):
            continue
        item_id = asset['id']
        out = asset.get('output') or {}
        webp_path = OUT_DIR / f'{item_id}.webp'
        if not webp_path.exists():
            continue
        sprite_meta[item_id] = {
            'src': f'./assets/v5/items/{item_id}.webp',
            'w': int(out.get('w', 0)),
            'h': int(out.get('h', 0)),
        }
        gp = asset.get('gameplay') or {}
        item_entry = {
            'id': item_id,
            'name': asset.get('name', item_id),
            'category': asset.get('category', 'tabletop_prop'),
            'stylePack': asset.get('stylePack', 'universal'),
            'roomTag': asset.get('roomTag', 'any'),
            'tier': asset.get('tier', 'box'),
            'w': gp.get('w', 1),
            'd': gp.get('d', 1),
            'h': gp.get('h', 0.6),
            'layer': gp.get('layer', 'small'),
            'rotatable': bool(gp.get('rotatable', True)),
            'sound': gp.get('sound', 'wood'),
            'scale': gp.get('scale', 1.0),
            'yBias': gp.get('yBias', 2),
            'surfaces': gp.get('surfaces', []),
        }
        if gp.get('interaction'):
            item_entry['interaction'] = gp['interaction']
        if gp.get('light'):
            item_entry['light'] = gp['light']
        if gp.get('layer') != 'scene':
            catalog_items[item_id] = item_entry

    meta_lines = [
        '(function (root) {',
        "  'use strict';",
        '  root.IsoHome = root.IsoHome || {};',
        '  root.IsoHome.SPRITE_META = ' + json.dumps(sprite_meta, ensure_ascii=False, indent=2) + ';',
        "}(typeof window !== 'undefined' ? window : globalThis));",
        '',
    ]
    META_JS.write_text('\n'.join(meta_lines), encoding='utf-8')

    cat_lines = [
        '(function (root) {',
        "  'use strict';",
        '  root.IsoHome = root.IsoHome || {};',
        '  root.IsoHome.INVENTORY_CATEGORIES = ' + json.dumps(
            [[entry['id'], entry['label']] for entry in registry['categories'] if entry['id'] != 'system_box'],
            ensure_ascii=False) + ';',
        '  root.IsoHome.INVENTORY_STYLES = ' + json.dumps(
            [[entry['id'], entry['label']] for entry in registry['stylePacks']], ensure_ascii=False) + ';',
        '  root.IsoHome.GENERATED_CATALOG = ' + json.dumps(catalog_items, ensure_ascii=False, indent=2) + ';',
        "}(typeof window !== 'undefined' ? window : globalThis));",
        '',
    ]
    CATALOG_ITEMS_JS.write_text('\n'.join(cat_lines), encoding='utf-8')
    return len(sprite_meta)


def rebuild_qa_sheet(registry):
    qa_tiles = []
    for asset in registry.get('assets', []):
        item_id = asset['id']
        webp_path = OUT_DIR / f'{item_id}.webp'
        if not webp_path.exists():
            continue
        sprite = Image.open(webp_path).convert('RGBA')
        size_b = webp_path.stat().st_size
        qa_tiles.append((item_id, asset.get('status', 'draft'), sprite, size_b))

    if not qa_tiles:
        return
    cols = 5
    rows = (len(qa_tiles) + cols - 1) // cols
    tw, th = 190, 210
    sheet_img = draw_checkerboard(cols * tw, rows * th)
    draw = ImageDraw.Draw(sheet_img)
    for idx, (item_id, status, sprite, size_b) in enumerate(qa_tiles):
        rr = idx // cols
        cc = idx % cols
        ox, oy = cc * tw, rr * th
        draw.rectangle([ox, oy, ox + tw - 1, oy + th - 1], outline=(190, 182, 170))
        preview = sprite.copy()
        preview.thumbnail((152, 152), Image.Resampling.LANCZOS)
        px = ox + (tw - preview.width) // 2
        py = oy + 12 + (152 - preview.height) // 2
        sheet_img.paste(preview, (px, py), preview)
        draw.text((ox + 8, oy + th - 34), f'{item_id}', fill=(55, 45, 35))
        draw.text((ox + 8, oy + th - 19), f'{sprite.width}x{sprite.height} ({size_b // 1024}KB) [{status[:3]}]', fill=(105, 95, 85))
    QA_PNG.parent.mkdir(parents=True, exist_ok=True)
    sheet_img.save(QA_PNG)


def main():
    parser = argparse.ArgumentParser(description='Process v5 isometric assets from registry.')
    parser.add_argument('--only', default='', help='Comma-separated asset IDs to reprocess')
    parser.add_argument('--sync-only', action='store_true', help='Only regenerate JS files from registry')
    args = parser.parse_args()

    registry = json.loads(REGISTRY_PATH.read_text(encoding='utf-8'))
    cat_map = {c['id']: c for c in registry.get('categories', [])}
    only_ids = {s.strip() for s in args.only.split(',') if s.strip()}
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    image_cache = {}
    processed_count = 0
    total_approved_bytes = 0
    now_iso = datetime.datetime.now().strftime('%Y-%m-%dT%H:%M:%S')

    if not args.sync_only:
        for asset in registry.get('assets', []):
            item_id = asset['id']
            if only_ids and item_id not in only_ids:
                continue
            src = asset.get('source') or {}
            if not src.get('file'):
                continue

            proc = asset.get('processing') or {}
            cat_info = cat_map.get(asset.get('category'), {})
            max_side = int(proc.get('maxSide') or cat_info.get('defaultMaxSide') or 160)
            quality = int(proc.get('webpQuality') or 84)
            preset = proc.get('despillPreset') or 'default'

            cell = extract_source_cell(asset, image_cache)
            # 窗外远景是整张不透明画面，保留天空和花瓣的粉色。
            if preset == 'opaque':
                cleaned, fg_ratio = cell.convert('RGB'), 1.0
            else:
                cleaned, fg_ratio = remove_magenta_bg(cell, preset)
            final_img = resize_max_side(cleaned, max_side)

            out_path = OUT_DIR / f'{item_id}.webp'
            final_img.save(out_path, format='WEBP', quality=quality, method=6)
            size_b = out_path.stat().st_size
            fw, fh = final_img.size

            warnings = []
            # 交互特写单独使用 20 KB 预算，不占用同类家具的尺寸限制。
            budget_b = 20000 if (asset.get('gameplay') or {}).get('layer') == 'scene' else int(cat_info.get('budgetBytes') or 16384)
            if size_b > budget_b:
                warnings.append(f'over_budget:{size_b}>{budget_b}')
            spill_ratio = 0 if preset == 'opaque' else inspect_edge_spill(final_img)
            if spill_ratio > 0.08:
                warnings.append(f'edge_magenta_spill:{spill_ratio:.2f}')
            if fg_ratio < 0.05:
                warnings.append(f'tiny_foreground:{fg_ratio:.2f}')

            asset['output'] = {
                'src': f'./assets/v5/items/{item_id}.webp',
                'w': fw,
                'h': fh,
                'bytes': size_b,
                'processedAt': now_iso,
                'warnings': warnings,
            }
            processed_count += 1
            print(f'{item_id:18s} -> {fw:3d}x{fh:3d}  {size_b:6d} B  warnings={warnings}')

    for asset in registry.get('assets', []):
        if asset.get('status') == 'approved' and asset.get('enabledInBuild', False):
            total_approved_bytes += int((asset.get('output') or {}).get('bytes', 0))

    REGISTRY_PATH.write_text(json.dumps(registry, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    synced_count = sync_generated_js(registry)
    if not args.sync_only:
        rebuild_qa_sheet(registry)

    print(
        f'Processed={processed_count}, SyncedApproved={synced_count}, '
        f'ApprovedWebPBytes={total_approved_bytes} ({total_approved_bytes / 1024:.1f} KiB)'
    )


if __name__ == '__main__':
    main()
