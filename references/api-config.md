# 生图 API 配置

本 skill 支持两类生图接口：OpenAI 兼容的 `/images/generations`，以及 DashScope 原生文生图接口（如 `qwen-image-3.0`）。模型能力、尺寸选项和参数支持情况以各平台文档为准，遇到 400 参数错误时先查平台文档再改参数。

## 配置优先级

从高到低：

1. 命令行参数：`--api-key`、`--base-url`、`--model`、`--size`
2. 环境变量：`DASHI_IMAGE_API_KEY`、`DASHI_IMAGE_BASE_URL`、`DASHI_IMAGE_MODEL`、`DASHI_IMAGE_SIZE`
3. 配置文件：`--config <path>` 指定的 JSON；默认不自动读取，需要显式传路径
4. 内置默认值：`https://api.openai.com/v1`、`gpt-image-1`、`1536x1024`

## DashScope 原生模式（qwen-image）

使用阿里云百炼的 `qwen-image-3.0` 时走 DashScope 原生接口，配置示例：

```json
{
  "apiKey": "sk-xxx",
  "baseUrl": "https://dashscope.aliyuncs.com/api/v1",
  "model": "qwen-image-3.0",
  "apiKind": "dashscope"
}
```

- 接口地址默认是 `https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation`，不需要额外配置。
- 默认同步调用。部分账号不支持异步任务，会返回 `AccessDenied: current user api does not support asynchronous calls`；遇到时不要设置 `async: true`，保持同步。
- `size` 使用星号分隔，例如 `1440*720`、`1024*1024`；不写 size 时使用模型默认尺寸。
- 默认开启 `prompt_extend` 提示词扩展；要关闭时在配置里写 `"promptExtend": false`。
- 同步响应会放在 `output.choices[].message.content[].image`，脚本已兼容；部分接口也返回 `output.results[].url`。

## 配置文件格式

```json
{
  "apiKey": "sk-xxx",
  "baseUrl": "https://api.siliconflow.cn/v1",
  "model": "Kwai-Kolors/Kolors",
  "size": "1536x1024"
}
```

建议长期配置保存在 `%USERPROFILE%\.config\dashi-ppt-illustrator.json`，只允许当前用户读写。

## 常见平台示例

| 平台 | baseUrl | 模型示例 | 备注 |
| --- | --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-image-1`、`dall-e-3` | 国际网络访问 |
| 阿里云百炼 | `https://dashscope.aliyuncs.com/api/v1` | `qwen-image-3.0` | DashScope 原生接口，`apiKind: dashscope` |
| SiliconFlow | `https://api.siliconflow.cn/v1` | `Kwai-Kolors/Kolors`、`black-forest-labs/FLUX.1-schnell` | 国内直连，模型名变化较快 |
| 智谱 | `https://open.bigmodel.cn/api/paas/v4` | `cogview-3-flash` | 兼容 v4 格式 |
| 阿里百炼 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `wanx2.1-t2i-turbo` | OpenAI 兼容模式 |
| 火山方舟 | `https://ark.cn-beijing.volces.com/api/v3` | `doubao-seedream-3-0-t2i` | 以 Ark 控制台模型 ID 为准 |

平台列表只是常见选项，不是白名单。用户给出其他 OpenAI 兼容端点时直接使用。

## 兼容性说明

- 脚本默认请求 `response_format: "b64_json"`；接口报参数不支持时会自动去掉该字段，改用接口返回的 URL 下载。
- 负面提示词通过 `negative_prompt` 字段发送；平台不支持时可去掉，由正向提示词控制。
- 部分平台对 `size` 的枚举有限制（如只支持 `1024x1024`），报错时按该平台文档调整。
- API key 校验失败会返回 401/403，先检查 key 是否有效、baseUrl 是否带 `/v1` 前缀。
