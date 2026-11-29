# 《掌心贴纸小屋》v4 AI 美术生图提示词与压缩规范

- **适用范围**：[v4 一层多房间 × 可换风景皮肤规划](./v4-multiroom-riverside-plan.md) 中的风景包与新家具/SR 闪卡精绘素材
- **生成工具**：优先使用 `image_gen` 或配置好 Key 的 `gemini-api image` 生成高清 PNG 原图，原始备份放入 `artifacts/v4/baseline/`（不入包），统一经 `cwebp` 压缩后放入 `dist/assets/`
- **统一画风锚点**：Cozy Japanese-French storybook hand-painted HD-2D miniature diorama illustration, warm cream & honey oak & sakura pastel palette, soft tactile lighting, crisp silhouette, zero text/watermark

---

## 一、A 组 · 日系晴空河堤风景包（7 张，目标总计 ≤ 350 KB）

> 存放路径：`dist/assets/scenery/riverside/`（实现 `SCENERY_THEMES.riverside_jp`）

### 1. `pano-day.webp`（白昼/黄昏 360° 无缝全景环幕，目标 ≤ 75 KB）
- **生成参数**：比例 `2:1`（或 `16:9` 裁为 `1024×512`），`cwebp -resize 1024 512 -q 78`
- **Prompt**：
  > Use case: game-skybox-panorama. Seamless horizontally tileable 360-degree equirectangular/cylindrical panoramic background painting for a cozy Japanese riverside residential town at warm late afternoon golden hour. Horizon line placed cleanly across the lower third. Gentle pastel sky transitioning from soft powder-blue above to warm peach-cream sunset near the horizon with soft hand-painted cumulus clouds. Across the middle horizon: tranquil shimmering river water reflecting golden light, distant misty soft green-blue hills, quiet low-rise Japanese neighborhood rooftops and utility poles silhouette, scattered pink sakura blossom trees along a grassy riverside embankment. Studio Ghibli and Makoto Shinkai inspired watercolor storybook illustration style. Left and right edges match seamlessly for 360 wrap. No foreground house, no characters, no text, no watermark.

### 2. `pano-night.webp`（静谧星月夜景 360° 无缝全景环幕，目标 ≤ 70 KB）
- **生成参数**：比例 `2:1`，`cwebp -resize 1024 512 -q 78`
- **Prompt**：
  > Use case: game-skybox-panorama. Seamless horizontally tileable 360-degree cylindrical panoramic night sky and Japanese riverside town background. Deep indigo-navy twilight sky fading to dusty plum-slate near the horizon, delicate crescent moon and gentle twinkling stars. Across the lower third: quiet dark river reflecting tiny warm amber lights from cozy distant Japanese houses along the grassy embankment and soft silhouetted cherry blossom trees. Peaceful anime storybook watercolor atmosphere. Left and right edges wrap seamlessly. No foreground house, no text, no watermark.

### 3. `yard-ground.webp`（庭院草坪与石板小院底图，目标 ≤ 80 KB）
- **生成参数**：比例 `1:1`，`cwebp -resize 1024 1024 -q 76`
- **Prompt**：
  > Use case: game-ground-texture. Top-down orthographic hand-painted stylized ground mat for a cozy Japanese riverside cottage garden yard. Center-lower area features warm beige stepping flagstones leading toward a clean central lawn pad; surrounded by lush hand-painted spring grass with tiny white clover, scattered pink sakura petals, dappled tree shadows, and soft mossy edges fading softly at the outer border. High-craft miniature diorama watercolor texture, warm neutral daylight, no buildings, no fences, no furniture, no cast wall shadows, no text.

### 4. `sakura-tree.webp`（蓬松手绘樱花大树立片，目标 ≤ 35 KB）
- **生成参数**：比例 `1:1` 透明背景，`cwebp -resize 512 512 -q 80`
- **Prompt**：
  > Use case: stylized-concept. Asset type: transparent HD-2D game scenery sprite. A single lush, rounded, fluffy blooming Japanese sakura cherry blossom tree in full soft pastel pink & cream bloom with natural textured brown trunk and a few delicate falling petals tucked close to the canopy. Hand-painted Ghibli-inspired storybook illustration, soft warm light, full tree trunk base to crown visible, centered filling 88% of canvas. Actual transparent background, no sticker white outline, no ground patch, no text.

### 5. `sycamore-tree.webp`（暖绿梧桐树 / 庭院大树立片，目标 ≤ 35 KB）
- **生成参数**：比例 `1:1` 透明背景，`cwebp -resize 512 512 -q 80`
- **Prompt**：
  > Use case: stylized-concept. Asset type: transparent HD-2D game scenery sprite. A single warm lush green rounded sycamore/camphor tree with layered leafy clusters in sage-olive and sunlit chartreuse tones and slender warm brown trunk. Hand-painted Japanese storybook diorama style, soft sunlit highlights, full tree visible, centered filling 88% of canvas. Actual transparent background, no sticker border, no ground patch, no text.

### 6. `wood-fence-flowers.webp`（低矮木栅栏与绣球花丛立片，目标 ≤ 25 KB）
- **生成参数**：比例 `16:9` 或 `1:1` 透明背景，`cwebp -resize 512 256 -q 78`
- **Prompt**：
  > Use case: stylized-concept. Asset type: transparent HD-2D game scenery prop. Front orthographic view of a charming low warm-honey wooden picket garden fence adorned with blooming pastel blue, cream, and blush pink hydrangea bushes and lush green leaves along the base. Hand-painted cozy Japanese neighborhood watercolor style, crisp clean silhouette. Actual transparent background, no sticker white border, no ground shadow, no text.

### 7. `errand-kiosk.webp`（街角万事屋温馨木质小亭正面立绘，目标 ≤ 35 KB）
- **生成参数**：比例 `1:1` 透明背景，`cwebp -resize 512 512 -q 80`
- **Prompt**：
  > Use case: stylized-concept. Asset type: transparent HD-2D game building facade sprite. Front-facing slightly elevated miniature wooden neighborhood errand kiosk / tiny cozy Japanese corner shop booth with warm sage-green painted wood siding, sloped shingled roof, cute striped cloth awning, warm glowing display counter window with tiny potted plants and a blank warm wooden signboard above the awning (leave signboard completely blank with no letters). Hand-painted storybook diorama style. Actual transparent background, no sticker border, no text or Chinese characters.

---

## 二、B 组 · 一层多房间核心家具与 SR 闪卡补充包（9 张，目标总计 ≤ 280 KB）

> 存放路径：`dist/assets/hd2d/`（与现有 `bear_lamp.webp`、`pig_soap_dish.webp`、`vinyl_player.webp` 共同装入 `extrasAtlas` `1024×1024`；统一 `cwebp -resize 512 512 -q 80`，单张控制在 20–38 KB）

### 1. `cream-sofa.webp`（阳光客厅 · 奶油云朵三人沙发 · N/R）
> Use case: stylized-concept. Asset type: transparent game furniture sprite for a cozy HD-2D miniature house. A plush cream bouclé cloud sofa with rounded puffy cushions, two soft blush-pink and sage throw pillows, and short honey-oak wooden legs, front three-quarter view. Finely painted tactile miniature realism, warm cream and oak palette, soft neutral light. Centered filling 90% of canvas. Actual transparent background, no sticker white border, no ground shadow, no text. Readable at 250px.

### 2. `coffee-table.webp`（阳光客厅 · 原木圆弧茶几 · N）
> Use case: stylized-concept. Asset type: transparent game furniture sprite for a cozy HD-2D miniature house. A low oval warm-oak wooden coffee table with smooth rounded edges, lower woven rattan shelf, and splayed tapered legs, elevated front three-quarter view, tabletop empty and clean so small props can sit on top. Finely painted tactile miniature realism, warm cream and oak palette. Centered filling 90% of canvas. Actual transparent background, no sticker border, no ground shadow, no text. Readable at 250px.

### 3. `wood-bookshelf.webp`（治愈书房 · 复古原木大书架 · R）
> Use case: stylized-concept. Asset type: transparent game furniture sprite for a cozy HD-2D miniature house. Front orthographic tall warm-oak wooden bookcase neatly filled with cozy pastel hardcover books, small ceramic vases, and stacked linen storage boxes, clean rectangular frame suitable for placing against a room wall. Finely painted tactile miniature realism. Centered filling 90% of canvas. Actual transparent background, no sticker border, no shadow, no text. Readable at 250px.

### 4. `clawfoot-tub.webp`（泡泡卫浴 · 奶油猫脚泡泡浴缸 · SR）
> Use case: stylized-concept. Asset type: transparent game furniture sprite for a cozy HD-2D miniature house. A charming vintage white-cream porcelain clawfoot bathtub with brass feet and faucet, filled with fluffy shimmering soap bubbles and a tiny yellow rubber duck on the rim, front three-quarter view. Finely painted tactile miniature realism, soft pastel highlights. Centered filling 90% of canvas. Actual transparent background, no sticker border, no ground shadow, no text. Readable at 250px.

### 5. `cat-tree.webp`（萌宠游乐房 · 原木绒垫猫爬架 · R）
> Use case: stylized-concept. Asset type: transparent game furniture sprite for a cozy HD-2D miniature house. A cute compact natural-wood cat tree tower with sisal scratching posts, a cozy round cream plush basket bed on top, a tiny wooden house cubby, and a hanging pom-pom toy, front view. Finely painted tactile miniature realism. Centered filling 90% of canvas. Actual transparent background, no sticker border, no shadow, no text. Readable at 250px.

### 6. `ragdoll-cat.webp`（萌宠 · 打盹布偶猫 · SR 闪卡）
> Use case: stylized-concept. Asset type: transparent game pet sprite for a cozy HD-2D miniature house. A fluffy long-haired cream-and-seal-point Ragdoll cat curled peacefully asleep with rosy cheeks and soft blue-violet eyes half-closed, three-quarter view. Finely painted tactile storybook illustration matching warm miniature realism. Centered filling 85% of canvas. Actual transparent background, no sticker border, no ground shadow, no text. Readable at 250px.

### 7. `strawberry-cake.webp`（桌面摆件 · 法式草莓奶油蛋糕 · N）
> Use case: stylized-concept. Asset type: transparent game tabletop prop sprite for a cozy HD-2D miniature house. A dainty whole strawberry shortcake with whipped cream frosting, fresh red strawberries, and mint leaves served on a scalloped vintage porcelain pedestal plate, elevated three-quarter view. Finely painted miniature realism. Centered filling 85% of canvas. Actual transparent background, no sticker border, no shadow, no text. Readable at 250px.

### 8. `arch-mirror.webp`（卧室/玄关 · 法式拱形全身镜 · R）
> Use case: stylized-concept. Asset type: transparent game furniture sprite for a cozy HD-2D miniature house. A tall French arched standing floor mirror with an ornate antique warm-brass and cream-wood frame, subtle pastel sky reflection tint on the glass, front slightly angled view. Finely painted tactile miniature realism. Centered filling 90% of canvas. Actual transparent background, no sticker border, no ground shadow, no text. Readable at 250px.

### 9. `neon-dessert-sign.webp`（甜品/客厅 · 霓虹甜品灯牌 · SR 闪卡）
> Use case: stylized-concept. Asset type: transparent game wall decor sprite for a cozy HD-2D miniature house. A cute pastel glowing neon-style wall sign shaped like a smiling croissant and coffee cup inside a warm pink-and-amber neon tube outline mounted on a clear rounded backing panel (icon only, no readable letters). Soft warm glow, front orthographic view. Centered filling 88% of canvas. Actual transparent background, no sticker border, no text. Readable at 250px.

---

## 三、C 组 · 预留法式街角风景替换包（V4-M4 可选扩展）

> 存放路径：`dist/assets/scenery/french/`（实现 `SCENERY_THEMES.french_street`，与 A 组文件同名同尺寸，直接热插拔）

| 替换文件 | 视觉内容定义 |
| --- | --- |
| `pano-day.webp` | 巴黎黄昏粉橘天际线、蒙马特风格暖灰与陶瓦坡顶街区、远方钟楼剪影 |
| `pano-night.webp` | 深蓝夜空下的法式街区暖黄窗户灯影与街头灯光氛围 |
| `yard-ground.webp` | 米色法式人字/扇形石板街角广场与路边苔藓花坛底图 |
| `sakura-tree.webp` / `sycamore-tree.webp` | 修剪精致的法式梧桐行道树与开花小梨树 |
| `wood-fence-flowers.webp` | 黑铁艺雕花围栏 + 复古街灯 + 爬墙月季花丛 |
| `errand-kiosk.webp` | 墨绿法式报刊/万事屋小花亭（保持招牌区空白由程序渲染中文店名） |
