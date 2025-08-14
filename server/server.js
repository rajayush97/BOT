import express from 'express';
import cors from 'cors';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { pipeline } from '@xenova/transformers';
import * as fuzz from 'fuzzball';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// --- Config knobs ---
const MODEL = process.env.MODEL || 'Xenova/all-MiniLM-L6-v2';
// For multilingual: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2'
const SEMANTIC_WEIGHT = 0.7;
const FUZZY_WEIGHT = 0.3;
const MATCH_THRESHOLD = 0.62;
const PORT = process.env.PORT || 8000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
// ---------------------

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json({ limit: '1mb' }));

let extractor;        // feature-extraction pipeline
let faqs = [];        // [{id, question, answer, textForEmbed}]
let emb = [];         // Array<Float32Array> normalized vectors

// --- Vector utils ---
function normalizeVec(v) {
  let sum = 0;
  for (const x of v) sum += x * x;
  const inv = 1 / Math.sqrt(sum || 1);
  return v.map(x => x * inv);
}
function meanPoolFromTensor(t) {
  // t.data: Float32Array, t.dims: [1, tokens, dim]
  const tokens = t.dims[1], dim = t.dims[2];
  const out = new Float32Array(dim);
  for (let tok = 0; tok < tokens; tok++) {
    const off = tok * dim;
    for (let d = 0; d < dim; d++) out[d] += t.data[off + d];
  }
  for (let d = 0; d < dim; d++) out[d] /= tokens || 1;
  return out;
}
function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) || 1);
}
async function embed(text) {
  const t = await extractor(text, { pooling: 'none', normalize: false });
  const pooled = meanPoolFromTensor(t);
  return normalizeVec(Array.from(pooled));
}

// --- Build index on boot ---
async function buildIndex() {
  const raw = JSON.parse(await fs.readFile(path.join(__dirname, 'faqs.json'), 'utf-8'));
  faqs = raw.map(x => ({
    id: x.id,
    question: x.question.trim(),
    answer: x.answer.trim(),
    textForEmbed: (x.question + ' ' + (x.aliases || []).join(' ')).trim()
  }));
  emb = [];
  for (const f of faqs) emb.push(await embed(f.textForEmbed));
  console.log(`Indexed ${faqs.length} FAQs using ${MODEL}`);
}

// --- Routes ---
app.get('/health', (_, res) => res.json({ status: 'ok', faqs: faqs.length, model: MODEL }));

app.post('/ask', async (req, res) => {
  const query = (req.body?.query || '').trim();
  const top_k = Math.min(parseInt(req.body?.top_k || 5), faqs.length || 1);
  if (!query) return res.json({ message: 'Please type a question.' });

  const qv = await embed(query);
  const sem = emb.map(v => cosine(v, qv)); // semantic
  const fuzzy = faqs.map(f => fuzz.token_set_ratio(query.toLowerCase(), f.question.toLowerCase()) / 100); // 0..1
  const final = sem.map((s, i) => SEMANTIC_WEIGHT * s + FUZZY_WEIGHT * fuzzy[i]);

  const idxs = Array.from(final.keys()).sort((a, b) => final[b] - final[a]).slice(0, top_k);
  const best = idxs[0];
  const bestScore = final[best];

  const suggestions = idxs.map(i => ({
    id: faqs[i].id,
    question: faqs[i].question,
    score: final[i],
    semantic: sem[i],
    fuzzy: fuzzy[i]
  }));

  if (bestScore >= MATCH_THRESHOLD) {
    res.json({
      answer: faqs[best].answer,
      match: { id: faqs[best].id, question: faqs[best].question, score: bestScore },
      suggestions: suggestions.slice(1, 3)
    });
  } else {
    res.json({ message: 'I didn’t find a confident match. Did you mean:', suggestions: suggestions.slice(0, 3) });
  }
});

// --- Boot ---
(async () => {
  extractor = await pipeline('feature-extraction', MODEL); // downloads model once, then caches
  await buildIndex();
  app.listen(PORT, () => console.log(`FAQ server listening on ${PORT} (CORS allowed: ${CLIENT_ORIGIN})`));
})();
