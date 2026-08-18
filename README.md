# Dashi PPT Illustrator

给 `dashi-ppt` skill 增加“可配置生图 API”能力的 skill。它根据用户需求自动规划配图、生成提示词、调用生图模型出图，再把图片插入 Dashi PPT 的媒体槽，最终交付可预览 HTML 或可导出 PPTX 的图文演示文稿。

## 功能

- 与 dashi-ppt skill 完整配合：选页、插槽、校验、渲染、导出一条龙。
- 生成前先询问用户“大概需要生成几张图片”，不擅自决定。
- 自动为每张图生成与 Dashi 主题匹配的统一风格提示词。
- 支持 OpenAI 兼容接口和阿里云 DashScope 原生 `qwen-image-3.0`。
- 批量并发生成、失败自动重试、`--dry-run` 占位模式。
- API key 只保存在本机，不会写入 HTML / PPTX / 日志。

## 前置依赖

- 已安装 `dashi-ppt` skill。
- Node.js 20+ 和 npm。
- 一个可用的生图 API：API key + 模型名。

## 首次使用提示

第一次使用本 skill 时，它会先提示你：

> 本 skill 需要与 dashi-ppt skill 配合使用，请先确认已经安装 dashi-ppt。
> 使用前请提供：
> 1. 你的生图 API key；
> 2. 要调用的生图模型（例如 `qwen-image-3.0`、`gpt-image-1`）。
> 你可以直接在对话中提供，也可以写入配置文件 `%USERPROFILE%\.config\dashi-ppt-illustrator.json`。

只有提供 API key 和模型后才会开始真实生图。

## 安装

1. 把 `dashi-ppt-illustrator` 目录放进你的 skills 目录，例如：
   - `C:\Users\<你>\.agents\skills\`
   - `C:\Users\<你>\.codex\skills\`
2. 确认 `dashi-ppt` skill 也安装在同一个 skills 目录。
3. 配置 API key 和模型（见下节）。
4. 在对话中直接描述你的 PPT 需求。

## 配置

配置文件 `%USERPROFILE%\.config\dashi-ppt-illustrator.json` 示例：

```json
{
  "apiKey": "sk-你的key",
  "baseUrl": "https://dashscope.aliyuncs.com/api/v1",
  "model": "qwen-image-3.0",
  "apiKind": "dashscope"
}
```

也可以使用环境变量：

```text
DASHI_IMAGE_API_KEY
DASHI_IMAGE_BASE_URL
DASHI_IMAGE_MODEL
DASHI_IMAGE_SIZE
DASHI_IMAGE_API_KIND
DASHI_IMAGE_ENDPOINT
DASHI_IMAGE_PROMPT_EXTEND
```

OpenAI 兼容接口示例：

```json
{
  "apiKey": "sk-你的key",
  "baseUrl": "https://api.openai.com/v1",
  "model": "gpt-image-1",
  "apiKind": "openai"
}
```

## 使用示例

直接说需求，例如：

> 帮我做一个“AI 教育产品发布会”PPT，受众是家长和老师，10 页左右，配图 6 张，先给我可预览 HTML，最后导出 PPTX。

流程：

1. 询问配图数量；
2. 确认 Dashi 主题风格；
3. 规划页面结构和媒体槽；
4. 自动写提示词并调用生图 API；
5. 图片插入 Dashi PPT 并完成排版；
6. 渲染、校验、交付预览地址或 PPTX 文件。

## 支持的生图接口

| 类型 | 说明 |
| --- | --- |
| OpenAI 兼容 | 默认，`apiKind: openai`，支持 OpenAI、SiliconFlow、智谱等 |
| DashScope 原生 | `apiKind: dashscope`，支持 `qwen-image-3.0` 文生图 |

## 目录结构

```text
dashi-ppt-illustrator/
├── SKILL.md
├── scripts/
│   └── generate-images.mjs
├── references/
│   ├── api-config.md
│   └── prompt-guide.md
└── evals/
    └── evals.json
```

## License

MIT
