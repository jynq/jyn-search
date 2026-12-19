/**
 * The single source of truth for the embedding model. The build script and the
 * browser worker both read this, so product vectors and query vectors always
 * come from the same model, revision and quantization.
 *
 * Candidates were compared with `npm run eval` (see README, "Choosing the model").
 */
export const MODELS = {
  'minilm-l12': {
    id: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
    dtype: 'q8',
    dim: 384,
    queryPrefix: '',
    passagePrefix: '',
  },
  'e5-small': {
    id: 'Xenova/multilingual-e5-small',
    dtype: 'q8',
    dim: 384,
    queryPrefix: 'query: ',
    passagePrefix: 'passage: ',
  },
  'e5-base': {
    id: 'Xenova/multilingual-e5-base',
    dtype: 'q8',
    dim: 768,
    queryPrefix: 'query: ',
    passagePrefix: 'passage: ',
  },
  'embeddinggemma': {
    id: 'onnx-community/embeddinggemma-300m-ONNX',
    dtype: 'q4',
    // The default q4 file uses GatherBlockQuantized, which the WASM backend cannot run.
    modelFileName: 'model_no_gather',
    dim: 768,
    queryPrefix: 'task: search result | query: ',
    passagePrefix: 'title: none | text: ',
  },
} as const;

export type ModelKey = keyof typeof MODELS;

/** Build scripts can try another model with EMBEDDING_MODEL=e5-small; the app always uses the default. */
const envKey = typeof process !== 'undefined' ? (process.env?.EMBEDDING_MODEL as ModelKey | undefined) : undefined;

export const DEFAULT_MODEL: ModelKey = 'embeddinggemma';
export const EMBEDDING_MODEL = MODELS[envKey && envKey in MODELS ? envKey : DEFAULT_MODEL];

export type EmbeddingModel = (typeof MODELS)[ModelKey];
