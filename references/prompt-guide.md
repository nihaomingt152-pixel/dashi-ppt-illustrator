# 生图提示词指南

图片要服务 PPT 的信息表达，同时保持整套 deck 视觉统一。写提示词时先想清楚这张图要承担哪个页面、哪句话的视觉证明，再动笔。

## 提示词结构

推荐顺序：主体 + 场景/动作 + 媒介/风格 + 构图 + 光线 + 细节。

```text
A robotic arm assembling a battery module on a clean production line,
industrial photography, shallow depth of field,
subject slightly right of center, cool blue ambient light with warm highlights,
precise engineering details, no people
```

负面提示词只放明确不想要的东西：

```text
text, watermark, logo, blurry, distorted, extra fingers, cluttered background
```

## 风格后缀映射

根据 dashi-ppt 的 `themePack` 追加统一风格后缀，让每张图天然贴合所选主题：

| themePack | 风格后缀（英文提示词片段） |
| --- | --- |
| `theme01` | `soft neumorphic 3D shapes, pastel palette, clean light background, soft shadows` |
| `theme02` | `vibrant neon purple and green glow, futuristic gradient lighting, dark cinematic background` |
| `theme03` | `dark code aesthetic, terminal accents, deep navy and cyan glow, precise technical lines` |
| `theme04` | `glossy candy glass, translucent pastel gradients, bright studio lighting, playful premium feel` |
| `theme05` | `chromatic data palette, clean geometric composition, white background, crisp color accents` |
| `theme06` | `dark knowledge graph, dense luminous network nodes, deep navy background, glowing connections` |
| `theme07` | `minimalist cold white research editorial, light gray, clean typographic space, high clarity` |
| `theme08` | `black and gold luxury, dramatic studio light, metallic texture, refined composition` |
| `theme09` | `deep blue editorial magazine, elegant photographic composition, sophisticated layout feel` |
| `theme10` | `premium gold financial charts, dark elegant background, refined data visualization aesthetic` |
| `theme11` | `energetic growth motion, vibrant orange and blue, dynamic upward composition, bold contrast` |
| `theme12` | `neon soundwave visualizer, dark background, electric cyan and magenta glow, music energy` |

## 尺寸选择

- 封面、全幅场景图：`1536x1024`。
- 方形卡片/图标场景：`1024x1024`。
- 竖版人物/产品特写：`832x1216`。
- 先看 `inspect:layout` 的媒体槽比例，再选最接近的尺寸；生成后按槽位拉伸可接受，但不要用方向差异太大的图硬塞。

## DashScope qwen-image 提示词

`qwen-image-3.0` 对中文长描述支持很好，适合把 Dashi 页面想要表达的场景直接写成一段完整画面描述。推荐按“画面整体氛围 + 背景层次 + 主体位置与细节 + 光影 + 风格质感”的顺序写，示例：

```text
画面是一张横幅城市街头摄影，午后暖阳从街道尽头照入。左侧建筑墙面被深绿色藤蔓覆盖，
右侧是虚化的街景和行人，中间一位年轻女性抱着花束回头微笑，黑色连衣裙与鲜花形成对比。
整体采用暖色胶片感处理，浅景深，光线柔和，细节清晰，无文字无水印。
```

不要依赖负面提示词，`prompt_extend` 会自动补足细节；画面里不要出现的元素（文字、水印、logo）直接在正文里说清楚。

## 禁忌

- 不让生图模型画数字、表格、图表文字；数据表达交给 dashi 页面组件。
- 不出现可读中文/英文字词、水印、logo、签名。
- 一张图只表达一个概念，多个主体容易散。
- 真实人物、品牌、建筑等敏感对象按用户确认后再生成；虚构场景不要用真实姓名。

## 示例

好：`A single specialty coffee cup on a warm wooden counter, latte art visible, soft morning window light, close-up, calm cozy cafe atmosphere`

坏：`coffee and business chart and people talking and logo`（多概念堆叠、含 logo）
