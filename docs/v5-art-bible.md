# 《掌心微缩家》v5 全局美术严格规范（Art Bible）

- **规范版本**：`v5.0`
- **适用范围**：所有后续 AI 2D 资产表、AI 2D 单品图、以及预留接入的 AI 图生 3D + Blender 批渲染素材
- **唯一标杆参考图（Golden Reference）**：[sheet1_large.png](file:///c:/Core/Code/Project/xhs-demo3/artifacts/v5/raw/sheet1_large.png)

> 本规范是入库质检（`pending_qa` → `approved`）的唯一硬性准绳。所有新增素材必须先满足本规范，才能同步进入 `dist/assets/v5/items/` 与小红书小工具离线 ZIP。

---

## 一、视角与几何铁律

1. **唯一投影**：严格 `2:1` 正交等距轴测投影（`30°` dimetric 俯视角，**零近大远小透视畸变**，所有同向棱边保持绝对平行）。
2. **唯一基准朝向（`rot = 0`）**：
   - 靠墙家具（床、沙发、书桌、书柜、衣柜、软木板、壁画等）一律**背面贴左后墙（`gx = 0`），正面朝右下（`+gx`）**。
   - 程序运行期水平镜像翻转（`scale(-1, 1)`）后即代表 `rot = 1`，自动完美贴合右后墙（`gy = 0`）朝左下（`+gy`）。
   - 严禁生成“纯正面正视图”“仰视角”或“朝向左后方背对镜头”的家具。
3. **承载面留空铁律**：
   - 书桌、茶几、书柜顶、床头柜、边几、置物架顶面等所有带有支撑面（`surfaces`）的家具，**顶面必须 100% 平整、干净、留空**，严禁 AI 在上面预画水杯、台灯、花瓶或杂物。
   - 软床被褥、沙发坐垫表面尽量平稳柔和，方便放抱枕与打盹宠物。
4. **地毯透视铁律**：
   - 地毯与地垫类资产必须严格铺平为 `2:1` 菱形平面，不得出现起翘卷边或正面梯形透视。

---

## 二、风格质感、主色盘与色相禁区

1. **质感锚点**：高端日法系奶油微缩盲盒 / Blender Cycles 软棚拍黏土手办风：
   - 边角做圆润微倒角（Plush Bevel），忌锋利直角；
   - 织物呈哑光羊羔绒/粗花呢颗粒，木器呈温润蜜糖橡木纹理，陶瓷呈半哑奶白釉质感，玻璃呈柔和通透琥珀/奶白。
   - **禁止**：硬黑漫画描边、扁平二次元矢量平涂、脏旧写实金属、任何可读文字/数字/水印/Logo。
2. **五大主色盘（单件高光与主体应融入以下柔和莫兰迪奶油色系）**：
   - **奶油白** `#F7F1E5`（主基调：床品、沙发、陶瓷、白纱）
   - **蜜糖橡木** `#D9A673`（木作：书桌、书柜、茶几、相框）
   - **腮红蜜桃** `#E9B4AA`（点缀：针织毯、草莓、花瓣、抱枕）
   - **鼠尾草绿** `#B7C8B3`（清新：植物、绘本封面、抹茶、绿意）
   - **琥珀暖金** `#F2BA68`（氛围：落日灯、黄铜件、烛光、夜灯）
3. **色相禁区**：
   - **严禁物品主体出现高饱和品红 / 荧光紫**（会与抠图底色冲突造成边缘误侵蚀）；
   - **严禁使用纯黑 `#000000` 死阴影或重黑色块**。
4. **唯一光源与零底影规则**：
   - 光源固定为 **左上 45° 柔和暖主光 + 环境柔漫反射**；
   - 原图背景与物体底脚外围**必须零投影、零地面切片、零贴纸白边**，所有落地接触阴影由渲染引擎按实际坐标与支撑面高度动态绘制。

---

## 三、背景与原图导入规格

1. **AI 2D 背景要求**：全画布平铺纯品红 `#FF00FF`（RGB `255, 0, 255`），零渐变、零网格线、零分割线、零文字编号。
2. **支持三种导入格式**：
   - **`sheet`（多格资产表）**：推荐 `2×2`（大/中件）或 `3×3`（桌面小物），也支持任意 `N×M`。每个单元格内物品居中，四周保留 **≥ 12% 品红安全留白**，相邻格子物品绝对不接触。
   - **`single`（单品 1:1 精绘）**：单张 `1:1` 方图仅放 1 件核心主推家具或 SR 摆件，适合需要高细节的大件或复杂轮廓件。
   - **`blender_render`（预留 3D 批渲染）**：由外部 Blender 无头摄影棚按相同 30° 正交相机导出的带完整 Alpha 透明通道 PNG；处理管线检测到有效透明通道时将跳过品红抠图，直接紧裁与 WebP 压缩。

---

## 四、资产四维分类体系

所有入库资产必须归属 1 个一级分类并填写完整二级标签：

### 1. 一级分类（8 大类，决定默认分辨率与游戏层级）

| 分类 ID | 中文名称 | 默认 `layer` | 最大边像素 | 单件 WebP 警戒线 | 逻辑底面 `w×d`（半格） |
| --- | --- | --- | --- | --- | --- |
| `large_furniture` | 大件家具 | `floor` | 300–320 px | ≤ 16 KB | `3×5` ~ `6×5` |
| `medium_furniture` | 中件家具 | `floor` | 220–260 px | ≤ 12 KB | `2×3` ~ `4×4` |
| `rug_floor` | 地毯织物 | `rug` | 300–340 px | ≤ 16 KB | `5×5` ~ `6×6` |
| `tabletop_prop` | 桌面摆件 | `small` | 120–140 px | ≤ 6 KB | `1×1` ~ `2×2` |
| `lighting` | 氛围灯饰 | `small` | 128–148 px | ≤ 6 KB | `1×1` ~ `2×2` |
| `wall_decor` | 墙面装饰 | `wall` | 180–220 px | ≤ 10 KB | `1×2` ~ `1×4` |
| `companion_pet` | 萌宠角色 | `small` | 160–180 px | ≤ 8 KB | `2×2` |
| `system_box` | 拆箱容器 | `box` | 160–180 px | ≤ 6 KB | `2×2` |

> **全局包体预算**：全库所有 `approved && enabledInBuild` 资产 WebP 合计目标 **≤ 1.2 MiB**（保证最终小工具离线 ZIP 稳控制在 **2 MiB** 建议线以内）。

### 2. 二级筛选维度
- **主题风格 `stylePack`**：`cream_french`（法式奶油）/ `jp_wood`（日系原木）/ `sweet_ins`（韩系甜品）/ `retro_study`（复古书房）/ `universal`（百搭通用）
- **房间归属 `roomTag`**：`living`（客厅）/ `bedroom`（卧室）/ `study`（书房）/ `bath`（卫浴）/ `balcony`（阳台花房）/ `any`（全屋通用）
- **经济层级 `tier`**：`starter`（初始精装）/ `box`（拆箱核心）/ `shop`（商店直购）/ `sr`（典藏互动）
- **审核状态 `status`**：`draft`（草稿）→ `pending_qa`（待质检）→ `approved`（已通过）/ `rejected`（驳回重绘）/ `archived`（归档停用）

---

## 五、7 项入库 QA 验收门禁（缺一不可）

1. **透视一致性**：对照 `sheet1_large.png`，`2:1` 等距棱边平行且朝右下（`rot=0`）。
2. **光照一致性**：左上 45° 柔暖主光，材质呈奶油黏土/羊羔绒/蜜糖橡木微缩质感。
3. **无底影与洁净背景**：底部无灰黑投影、无地面块、无贴纸白边。
4. **抠图边缘纯净度**：在工作台「棋盘格 + 雨夜深蓝底」下检查，边缘零粉紫光晕、把手/镂空孔洞已完全清透。
5. **承载面可用性**：所有需摆放小物的桌柜顶面无预绘杂物，且在右侧等距精校画布上摆上一只测试杯后高度 `zOffset` 严丝合缝。
6. **锚点与镜像**：`yBias`、`scale` 贴地无浮空，切换 `rot=1` 镜像后方向自然不歪斜。
7. **字节体积合规**：未触发 `over_budget` 预算超标告警。

---

## 六、标准 AI Prompt 模板（与工作台 Prompt 生成器同源）

### 通用锁定前缀（所有模板强制包含）
> `Generate a 1:1 square image matching the exact style, camera angle, lighting, and magenta background of the reference image artifacts/v5/raw/sheet1_large.png. Projection: strict 2:1 isometric orthographic projection (30-degree dimetric camera angle, zero perspective distortion, parallel edges), facing bottom-right. Art style: cute cozy 3D clay and storybook miniature dollhouse toy render (Blender Cycles soft studio render of a Japanese-French cream blind-box miniature), palette of warm cream (#F7F1E5), honey oak (#D9A673), blush pink (#E9B4AA), muted sage (#B7C8B3), rounded plush bevels, soft warm top-left key light. Background: flat, solid, uniform neon magenta (#FF00FF) everywhere, ZERO gradient, ZERO floor tiles, ZERO grid lines, ZERO drop shadow, ZERO cast shadow, ZERO text or labels.`

### 场景补充约束
- **2×2 大/中件资产表**：`A clean 2x2 grid of 4 distinct miniature items (2 rows x 2 columns), well-centered inside each quadrant with generous empty magenta margin (>12%) so NO object ever touches borders or adjacent objects.`
- **3×3 桌面摆件资产表**：`A clean 3x3 grid of 9 distinct miniature tabletop props (3 rows x 3 columns), centered inside each cell with generous empty magenta margin.`
- **单品 1:1 精绘**：`A single isolated miniature object centered and filling ~78% of the canvas with clean magenta margin all around.`
- **带承载面的桌/柜/几必加句**：`The top surface MUST be completely flat, empty, and clean (zero mugs, books, lamps, or clutter on top) so small props can sit on it.`
- **地毯必加句**：`Lying completely flat in strict 2:1 isometric diamond perspective matching the floor plane.`
- **墙饰必加句**：`Angled cleanly in the left-back 2:1 isometric wall plane facing bottom-right, with zero readable text.`

---

## 七、交互特写、动效分层件与全链路音效美术红线

> 当开发拆箱特写、门口门廊、撸猫 SPA、擦窗与手撕盲袋等互动舞台时，**严禁跳戏为普通扁平网页弹窗**。完整动效曲线、状态机与 Foley 音效参数详见 [v5-interaction-art-spec.md](./v5-interaction-art-spec.md)。

1. **视觉同源铁律**：所有特写精灵（如翻肚皮求撸小橘猫、门廊入户门组件、独立箱体与翻盖、手冲咖啡杯与铜水壶）必须使用本规范五大主色盘与奶油黏土手办渲染质感，按 `#FF00FF` 纯品红去背标准接入 `data/v5-assets-registry.json` 并经过工作台棋盘格 + 雨夜深底双查。
2. **动态部件分离制作**：凡涉及可折叠、可剥离、可连续形变的部件（如拆箱时的**跟手卷曲胶带、左右双翼箱盖、盒内暖金溢光、纸屑微粒**，以及擦窗的**柔边水雾遮罩**），由 Canvas 2D 按等距几何与物理缓动程序化绘制，确保 60fps 跟手且无贴图撕裂。
3. **特写资产预算控制**：单个特写弹窗级精灵最长边不超过 `380px`，单张 WebP 控制在 **≤ 20 KB**，所有特写资源合计不挤占主家具库预算，保证全库总离线 ZIP 稳在 **2 MiB** 建议线以内。
