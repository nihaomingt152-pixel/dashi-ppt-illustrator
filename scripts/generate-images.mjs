#!/usr/bin/env node
/**
 * 批量生图脚本：支持两类生图接口。
 *
 * 1. OpenAI 兼容的 /images/generations（默认）
 * 2. DashScope 原生文生图 multimodal-generation（apiKind: dashscope）
 *
 * 用法：
 *   node generate-images.mjs --plan <plan.json> [--out <dir>] [--dry-run]
 *
 * 图片计划 JSON 支持两种形态：
 *   ["array", "of", "image objects"]
 *   {"images": [ ... ]}
 *
 * 每条图片对象：
 *   {
 *     "id": "cover-hero",
 *     "prompt": "英文或中文提示词",
 *     "fileName": "cover-hero.png",
 *     "size": "1440*720"
 *   }
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const DEFAULT_MODEL = "gpt-image-1";
const DEFAULT_SIZE = "1536x1024";
const DEFAULT_CONCURRENCY = 3;
const DEFAULT_RETRIES = 2;
const DEFAULT_TIMEOUT_MS = 180_000;
const DEFAULT_DASHSCOPE_ENDPOINT = "/services/aigc/multimodal-generation/generation";

const ENV_MAP = {
  apiKey: "DASHI_IMAGE_API_KEY",
  baseUrl: "DASHI_IMAGE_BASE_URL",
  model: "DASHI_IMAGE_MODEL",
  size: "DASHI_IMAGE_SIZE",
  apiKind: "DASHI_IMAGE_API_KIND",
  endpoint: "DASHI_IMAGE_ENDPOINT",
  promptExtend: "DASHI_IMAGE_PROMPT_EXTEND",
};

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const eq = token.indexOf("=");
    const name = eq >= 0 ? token.slice(2, eq) : token.slice(2);
    let value;
    if (eq >= 0) {
      value = token.slice(eq + 1);
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
      value = argv[i + 1];
      i += 1;
    } else {
      value = "true";
    }
    args[name] = value;
  }
  return args;
}

function loadConfigFile(filePath) {
  if (!filePath) return {};
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`配置文件不存在: ${resolved}`);
  }
  const raw = fs.readFileSync(resolved, "utf8");
  return JSON.parse(raw);
}

function resolveConfig(args) {
  const fileConfig = loadConfigFile(args.config);
  const config = { ...fileConfig };
  for (const key of Object.keys(ENV_MAP)) {
    const envValue = process.env[ENV_MAP[key]];
    if (envValue) config[key] = envValue;
  }
  if (args["api-key"]) config.apiKey = args["api-key"];
  if (args["base-url"]) config.baseUrl = args["base-url"];
  if (args.model) config.model = args.model;
  if (args.size) config.size = args.size;
  if (args["api-kind"]) config.apiKind = args["api-kind"];
  if (args.endpoint) config.endpoint = args.endpoint;
  if (args["prompt-extend"]) config.promptExtend = args["prompt-extend"] !== "false";
  config.sizeExplicit = Boolean(fileConfig.size || process.env[ENV_MAP.size] || args.size);
  config.apiKind = config.apiKind || "openai";
  config.baseUrl = (config.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  config.model = config.model || DEFAULT_MODEL;
  config.size = config.size || DEFAULT_SIZE;
  config.endpoint = config.endpoint || (config.apiKind === "dashscope" ? DEFAULT_DASHSCOPE_ENDPOINT : "/images/generations");
  if (!config.endpoint.startsWith("/")) config.endpoint = `/${config.endpoint}`;
  config.concurrency = Number(args.concurrency || config.concurrency || DEFAULT_CONCURRENCY);
  config.retries = Number(args.retries || config.retries || DEFAULT_RETRIES);
  config.timeoutMs = Number(args.timeout || config.timeoutMs || DEFAULT_TIMEOUT_MS);
  return config;
}

function loadPlan(planPath) {
  if (!planPath) {
    throw new Error("缺少 --plan <图片计划 JSON>");
  }
  const resolved = path.resolve(planPath);
  const raw = JSON.parse(fs.readFileSync(resolved, "utf8"));
  const images = Array.isArray(raw) ? raw : raw.images;
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error("图片计划中没有 images 数组");
  }
  return images.map((image, index) => ({
    id: String(image.id || `image-${index + 1}`),
    prompt: String(image.prompt || "").trim(),
    fileName: image.fileName || `${image.id || `image-${index + 1}`}.png`,
    size: image.size || undefined,
  }));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callOpenAiGeneration(image, config) {
  const url = `${config.baseUrl}${config.endpoint}`;
  const body = {
    model: config.model,
    prompt: image.prompt,
    n: 1,
    size: image.size || config.size,
    response_format: "b64_json",
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) {
      let detail = text.slice(0, 500);
      // 部分兼容服务不支持 response_format，去掉该字段重试一次。
      if (/response_format|unsupported parameter|invalid parameter/i.test(detail)) {
        delete body.response_format;
        return callOpenAiGenerationWithoutFormat(image, config, body);
      }
      throw new Error(`HTTP ${response.status}: ${detail}`);
    }
    return parseOpenAiResponse(text);
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAiGenerationWithoutFormat(image, config, body) {
  const url = `${config.baseUrl}${config.endpoint}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${text.slice(0, 500)}`);
    }
    return parseOpenAiResponse(text);
  } finally {
    clearTimeout(timer);
  }
}

function parseOpenAiResponse(text) {
  const data = JSON.parse(text);
  const item = data?.data?.[0];
  if (!item) {
    throw new Error(`生图接口响应缺少 data[0]: ${text.slice(0, 300)}`);
  }
  if (item.b64_json) return { buffer: Buffer.from(item.b64_json, "base64") };
  if (item.image) {
    const base64 = String(item.image).split(",").pop();
    return { buffer: Buffer.from(base64, "base64") };
  }
  if (item.url) return { url: item.url };
  throw new Error(`生图接口响应无法识别: ${JSON.stringify(item).slice(0, 300)}`);
}

async function callDashScopeGeneration(image, config) {
  const url = `${config.baseUrl}${config.endpoint}`;
  const parameters = {};
  if (config.promptExtend !== false) parameters.prompt_extend = true;
  const size = image.size || config.size;
  if (size && (image.size || config.sizeExplicit)) parameters.size = size;
  const body = {
    model: config.model,
    input: {
      messages: [
        {
          role: "user",
          content: [{ text: image.prompt }],
        },
      ],
    },
    parameters,
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const headers = {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    };
    // 部分账号不支持异步任务，默认走同步接口；配置 async: true 时才使用异步轮询。
    if (config.async === true) headers["X-DashScope-Async"] = "enable";
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`DashScope HTTP ${response.status}: ${text.slice(0, 500)}`);
    }
    const data = JSON.parse(text);
    const output = data?.output || {};
    if (output.task_id && config.async === true) {
      const resultUrl = await pollDashScopeTask(output.task_id, config);
      return { url: resultUrl };
    }
    if (output.task_id) {
      throw new Error(`接口返回异步任务但当前账号不支持异步调用: ${text.slice(0, 400)}`);
    }
    const result = output.results?.[0];
    if (result?.url) return { url: result.url };
    // qwen-image 同步返回 choices[].message.content 数组，其中 image 字段为图片 URL。
    const choice = output.choices?.[0];
    const content = choice?.message?.content || [];
    const imageItem = content.find((item) => item?.type === "image" && item.image);
    if (imageItem?.image) return { url: imageItem.image };
    throw new Error(`DashScope 响应缺少任务或图片: ${text.slice(0, 400)}`);
  } finally {
    clearTimeout(timer);
  }
}

async function pollDashScopeTask(taskId, config) {
  const url = `${config.baseUrl}/tasks/${taskId}`;
  const deadline = Date.now() + config.timeoutMs;
  let lastStatus = "";
  while (Date.now() < deadline) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    let response;
    try {
      response = await fetch(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${config.apiKey}` },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    const text = await response.text();
    if (!response.ok) {
      throw new Error(`查询 DashScope 任务失败: HTTP ${response.status}: ${text.slice(0, 400)}`);
    }
    const data = JSON.parse(text);
    const status = data?.output?.task_status || lastStatus;
    lastStatus = status;
    if (status === "SUCCEEDED") {
      const urlValue = data?.output?.results?.[0]?.url;
      if (!urlValue) throw new Error(`DashScope 任务成功但没有图片 URL: ${text.slice(0, 400)}`);
      return urlValue;
    }
    if (status === "FAILED" || status === "CANCELED") {
      throw new Error(`DashScope 任务 ${status}: ${text.slice(0, 400)}`);
    }
    await sleep(2500);
  }
  throw new Error(`DashScope 任务超时，最后状态: ${lastStatus}`);
}

async function downloadImage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`下载图片失败: HTTP ${response.status}`);
    }
    return Buffer.from(await response.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

function hashColor(id) {
  const hash = crypto.createHash("sha1").update(id).digest();
  return [hash[0], hash[1], hash[2]];
}

function makeChunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = crc32(Buffer.concat([typeBuffer, data]));
  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc >>> 0, 0);
  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

let crcTable = null;
function crc32(buffer) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePlaceholderPng(width, height, rgb) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 位深 8
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0; // 无滤波
    for (let x = 0; x < width; x += 1) {
      const pixel = rowStart + 1 + x * 3;
      raw[pixel] = rgb[0];
      raw[pixel + 1] = rgb[1];
      raw[pixel + 2] = rgb[2];
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", idat),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function parseSize(size) {
  const match = /^(\d+)[xX*](\d+)$/.exec(String(size));
  if (!match) {
    return { width: 1536, height: 1024 };
  }
  const width = Math.min(Number(match[1]), 4096);
  const height = Math.min(Number(match[2]), 4096);
  return { width, height };
}

async function saveImage(image, config, outDir, dryRun) {
  if (dryRun) {
    const { width, height } = parseSize(image.size || config.size);
    const buffer = makePlaceholderPng(width, height, hashColor(image.id));
    const outputPath = path.join(outDir, image.fileName);
    fs.writeFileSync(outputPath, buffer);
    return { file: path.resolve(outputPath), source: "dry-run-placeholder" };
  }
  if (!config.apiKey) {
    throw new Error("缺少 API key；请设置 DASHI_IMAGE_API_KEY 或提供 --api-key");
  }
  const result =
    config.apiKind === "dashscope"
      ? await callDashScopeGeneration(image, config)
      : await callOpenAiGeneration(image, config);
  let buffer;
  if (result.buffer) {
    buffer = result.buffer;
  } else {
    buffer = await downloadImage(result.url);
  }
  if (!buffer || buffer.length === 0) {
    throw new Error("生图接口返回了空文件");
  }
  const outputPath = path.join(outDir, image.fileName);
  fs.writeFileSync(outputPath, buffer);
  return { file: path.resolve(outputPath), source: config.apiKind === "dashscope" ? "dashscope" : "api" };
}

async function runPool(items, limit, worker) {
  let nextIndex = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= items.length) return;
      await worker(items[index], index);
    }
  });
  await Promise.all(workers);
}

async function generateOneWithRetry(image, config, outDir, dryRun) {
  let lastError;
  for (let attempt = 0; attempt <= config.retries; attempt += 1) {
    try {
      return await saveImage(image, config, outDir, dryRun);
    } catch (error) {
      lastError = error;
      if (attempt < config.retries) {
        const wait = Math.min(1000 * 2 ** attempt, 8000);
        console.error(`[${image.id}] 第 ${attempt + 1} 次失败，${wait}ms 后重试: ${error.message}`);
        await sleep(wait);
      }
    }
  }
  throw lastError;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const config = resolveConfig(args);
  const images = loadPlan(args.plan);
  const outDir = path.resolve(args.out || "generated-images");
  const dryRun = args["dry-run"] === "true" || args["dry-run"] === true;
  fs.mkdirSync(outDir, { recursive: true });

  const results = new Array(images.length);
  await runPool(images, config.concurrency, async (image, index) => {
    try {
      const saved = await generateOneWithRetry(image, config, outDir, dryRun);
      results[index] = { id: image.id, file: saved.file, source: saved.source, status: "ok" };
    } catch (error) {
      results[index] = { id: image.id, status: "failed", error: error.message };
    }
  });

  const okCount = results.filter((r) => r.status === "ok").length;
  const failedCount = results.length - okCount;
  const summary = {
    dryRun,
    outputDir: outDir,
    apiKind: config.apiKind,
    model: config.model,
    size: config.size,
    okCount,
    failedCount,
    images: results,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (failedCount > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`生图失败: ${error.message}`);
  process.exit(1);
});
