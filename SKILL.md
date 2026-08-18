---
name: dashi-ppt-illustrator
description: 用户要做带 AI 配图的 PPT / 演示文稿时使用。触发场景包括“给 PPT 自动配图”“生成插图并插入 PPT”“根据内容生图做 PPT”“用生图模型给演示文稿配图”，或用户提供了生图 API key、模型名并要求交付图文并茂的 HTML/PPTX。本 skill 与 dashi-ppt 配合：先规划图片、调用 OpenAI 兼容或 DashScope 原生生图 API 批量出图，再按 dashi-ppt 工作流渲染可预览、可导出 PPTX 的 HTML。生成图片数量必须先问用户；用户未提供 API key 或模型时也要先确认。
---

# Dashi PPT Illustrator

给 Dashi PPT 增加“可配置生图 API”能力。本 skill 不重做排版，只负责两件事：把用户需求拆成统一风格的图片计划，并把生成的图片正确插入 dashi-ppt 的媒体槽。

当前版本: `0.2.0`

## 首次使用提示

用户第一次使用本 skill、还没有提供 API key / 模型，或没有确认已安装 dashi-ppt 时，先向用户输出下面这段提示，再继续后续流程：

> 本 skill 需要与 dashi-ppt skill 配合使用，请先确认已经安装 dashi-ppt。
> 使用前请提供：
> 1. 你的生图 API key；
> 2. 要调用的生图模型（例如 `qwen-image-3.0`、`gpt-image-1`）。
> 你可以直接在对话中提供，也可以写入配置文件 `%USERPROFILE%\.config\dashi-ppt-illustrator.json`。

只有用户提供配置或明确允许使用已有配置后，才能开始真实生图。

## 前置条件

- 已安装 `dashi-ppt` skill。先定位它的 `SKILL.md`（通常在 `.agents/skills/dashi-ppt/SKILL.md`），完整阅读后再开始，本 skill 的所有 Dashi 规则都以它为准。
- Node.js 20+、npm 可用；dashi-ppt 首次渲染时会自动安装依赖。
- Windows 上 Dashi 的本地预览服务需要 OpenSSL 生成 HTTPS 证书；预览启动报 `OpenSSL executable not found` 时，把本机 openssl 的绝对路径设为 `OPENSSL_PATH` 环境变量再重跑（例如 Git 自带的 `E:\Git\usr\bin\openssl.exe`）。
- 生图 API 配置：OpenAI 兼容或 DashScope 原生（如 `qwen-image-3.0`）的 `baseUrl + apiKey + model`，配置方式见 `references/api-config.md`。

## 必问项

以下信息缺一不可，用户没给时必须先问，不得擅自代选：

1. **图片数量**：用户没有指定时，必须暂停并明确询问“大概需要生成几张图片”，给出 4 / 6 / 8 / 10 的建议范围并等待答复。只有用户明确说“由你定”“别问了”时才默认 6 张左右，且不超过所选页面的媒体槽总数。
2. **主题风格**：按 dashi-ppt 规则先展示风格图并让用户选择；用户明确整体委托时才自选。
3. **生图配置**：API key 和模型名。用户没给时先询问；用户愿意后续配置环境变量或配置文件时也可以，但在 key 可用之前不要开始真实生图。

## 工作流

1. 提炼用户目标：`title`、`goal`、`audience`、`owner`、页数、内容重点、交付格式（HTML 或 PPTX），并形成验收清单。
2. 确认必问项（图片数量、主题风格、生图配置）。
3. 读取 dashi-ppt 的 `SKILL.md`，遵循它的页面契约、校验和交付规则。
4. 按图片数量规划 deck：用 dashi 的 `layout:query --needs-media --planned-images <n> --image-gen` 选出足够数量的带媒体槽页面；对候选页用 `inspect:layout` 查看 `mediaSlots` 的字段路径和比例，确保图片数与槽位数匹配。
5. 编写图片计划 JSON，例如 `output/<deck-name>/image-plan.json`：

```json
{
  "images": [
    {
      "id": "cover-hero",
      "prompt": "A cozy specialty coffee shop counter, latte art close-up, warm morning light",
      "negativePrompt": "text, watermark, logo, cluttered background",
      "fileName": "cover-hero.png",
      "size": "1536x1024"
    }
  ]
}
```

   提示词按 `references/prompt-guide.md` 编写，每张图必须带与所选 themePack 匹配的统一风格后缀。

6. 运行生图脚本：

```powershell
node "<skill-root>/scripts/generate-images.mjs" `
  --plan "output/<deck-name>/image-plan.json" `
  --out "output/<deck-name>/images"
```

   配置通过环境变量、`--config` 文件或 `--api-key / --base-url / --model` 传入；DashScope 原生接口用 `--api-kind dashscope` 或配置文件里的 `"apiKind": "dashscope"`。不想消耗 API 额度时加 `--dry-run` 生成占位图，仅用于流程验证。

7. 检查脚本输出的 summary JSON：`failedCount` 必须为 0；失败的图调整提示词或配置后重跑，不要带着空槽进入渲染。
8. 用 dashi 的 `media:stage` 把生成图片登记到本次 deck，取得 goal.json 可用的相对路径。
9. 写 `goal.json`：媒体槽只引用 deck 内相对路径；然后跑 `props:safe` 和 `validate:goal-spec`。
10. 调用 dashi 渲染脚本（Windows 用 `render_goal_deck.ps1`）输出 HTML。
11. 核对每个被引用的图片在 `ppt/` 下真实存在、HTML 包含文件名、素材不重复使用；跑 `validate:swiss` 和 `validate:goal-copy`。
12. 执行成果验收：逐页检查目标、内容、结构、图片与文案是否匹配、首尾页非空白。
13. 按交付格式回复：默认只给 `http://127.0.0.1:<port>/` 预览地址；明确要 PPTX 时调用 dashi 导出接口，只给最终文件路径。
14. 运行 dashi-ppt 的版本检查脚本；有输出就附在最终回复末尾提醒用户。

## 图片规划原则

- 一张图只服务一个页面/一个核心信息，每个素材最多使用一次；图片数不够或超过槽位时调整页数或换无媒体页，不留空槽。
- 所有图片保持同一视觉语言：同一风格后缀、接近的色调、一致的光影和构图密度。
- 图片尺寸与媒体槽比例匹配，优先 `1536x1024` 横图、`1024x1024` 方图、`832x1216` 竖图。
- 图片中不出现可读文字、水印、logo 或与内容无关的元素；确有图表数字需求时用 dashi 页面自带的图表，不让生图模型画数字。
- 生图失败先修提示词或参数，再重跑；不要用占位图冒充最终交付。

## API key 安全

- API key 只传给生图脚本，绝不写入 `goal.json`、HTML、PPTX、日志或交付说明。
- 用户会话中直接给的 key 优先用 `--api-key` 或环境变量传递，不要落盘；长期使用建议写入 `%USERPROFILE%\.config\dashi-ppt-illustrator.json`，配置文件权限只对当前用户开放。
- 无 key 时不真实生图：可以 `--dry-run` 验证流程，或退回 dashi-ppt 无媒体模式，并在交付说明中如实告知。

## 参考文件

- `references/api-config.md`：平台接入、环境变量、配置文件格式。
- `references/prompt-guide.md`：提示词结构、主题风格映射、尺寸与禁忌。
