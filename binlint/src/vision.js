/**
 * Binlint — on-device item recognition
 *
 * CLIP's vision tower runs in the browser through transformers.js; the prompt
 * bank's text embeddings are precomputed at build time (src/prompt-embeddings.json,
 * ~180 KB) so a device only downloads the vision half of the model — 63 MB
 * instead of 150 MB — and there is no text encoder to warm up before the first
 * scan.
 *
 * Why zero-shot instead of a trained classifier: waste categories are not a
 * fixed vocabulary. Cities grade materials differently and packaging changes
 * every season, so the prompt bank is data that a pull request can edit, in the
 * same way the rule packs are.
 *
 * Scores are a softmax over the prompt bank, which makes "0.31" comparable
 * between images and makes a flat distribution (a blurry photo of a whole bin)
 * read as low confidence rather than as a confident wrong answer.
 */

import { env, AutoProcessor, CLIPVisionModelWithProjection, RawImage } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';
import { ITEMS } from './catalog.js';

const MODEL_ID = 'Xenova/clip-vit-base-patch32';
const EMBEDDINGS_URL = new URL('./prompt-embeddings.json', import.meta.url);
const TEMPERATURE = 100;

/** One prompt per item: the cheapest text encoder is the one you never run. */
export const PROMPTS = ITEMS.map((item) => ({ itemId: item.id, text: item.prompts[0] }));

let session = null;
let loadPromise = null;

export function isLoaded() {
  return session !== null;
}

async function loadEmbeddings() {
  const response = await fetch(EMBEDDINGS_URL);
  if (!response.ok) throw new Error(`prompt embeddings: ${response.status}`);
  const data = await response.json();
  if (!data.vectors || data.vectors.length !== PROMPTS.length) {
    throw new Error('prompt embeddings do not match the catalogue; run tools/embed-prompts.mjs');
  }
  return data.vectors.map((row) => Float32Array.from(row));
}

/**
 * Load the vision encoder and the prompt vectors.
 * Safe to call repeatedly: concurrent callers share one download.
 */
export async function loadModels(onProgress = () => {}) {
  if (session) return session;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    onProgress({ status: 'vectors', progress: 0.02 });
    const [textVectors, processor, model] = await Promise.all([
      loadEmbeddings(),
      AutoProcessor.from_pretrained(MODEL_ID),
      CLIPVisionModelWithProjection.from_pretrained(MODEL_ID, {
        dtype: 'q4',
        progress_callback: (info) => {
          if (info && info.status === 'progress' && typeof info.progress === 'number') {
            onProgress({ status: 'downloading', progress: info.progress / 100, file: info.file });
          }
        },
      }),
    ]);

    session = { model, processor, textVectors };
    onProgress({ status: 'ready', progress: 1 });
    return session;
  })();

  try {
    return await loadPromise;
  } catch (error) {
    loadPromise = null;
    throw error;
  }
}

/**
 * Rank the catalogue against an image.
 * @param {string|Blob|RawImage} source  URL, blob, or RawImage
 */
export async function identify(source, { topK = 4 } = {}) {
  const { model, processor, textVectors } = await loadModels();

  const image = await toRawImage(source);
  const inputs = await processor(image);
  const output = await model(inputs);
  const features = output.image_embeds || output.logits || Object.values(output)[0];
  const imageVector = normaliseRow(features.data, features.dims[features.dims.length - 1]);

  const logits = textVectors.map((vector) => dot(vector, imageVector) * TEMPERATURE);
  const probabilities = softmax(logits);

  const candidates = probabilities
    .map((score, index) => ({ itemId: PROMPTS[index].itemId, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  const confident =
    candidates.length > 1 && candidates[0].score > 0.18 && candidates[0].score > candidates[1].score * 1.25;

  return { candidates, confident };
}

async function toRawImage(source) {
  if (source instanceof RawImage) return source;
  if (source instanceof Blob) return RawImage.fromBlob(source);
  if (typeof source === 'string' && source.startsWith('data:')) {
    const blob = await (await fetch(source)).blob();
    return RawImage.fromBlob(blob);
  }
  return RawImage.fromURL(source);
}

/* ------------------------------------------------------------------ *
 * Small tensor helpers — plain arrays, no math library needed.
 * ------------------------------------------------------------------ */

function normaliseRow(data, cols) {
  const row = new Float32Array(cols);
  let norm = 0;
  for (let i = 0; i < cols; i += 1) {
    const v = data[i];
    row[i] = v;
    norm += v * v;
  }
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < cols; i += 1) row[i] /= norm;
  return row;
}

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
}

function softmax(logits) {
  const max = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - max));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map((v) => v / total);
}
