const MODELS = {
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
    // The default q4 model cannot run on the WASM backend.
    modelFileName: 'model_no_gather',
    dim: 768,
    queryPrefix: 'task: search result | query: ',
    passagePrefix: 'title: none | text: ',
  },
} as const;

export type ModelKey = keyof typeof MODELS;

const envKey = typeof process !== 'undefined' ? (process.env?.EMBEDDING_MODEL as ModelKey | undefined) : undefined;

const DEFAULT_MODEL: ModelKey = 'embeddinggemma';
export const EMBEDDING_MODEL = MODELS[envKey && envKey in MODELS ? envKey : DEFAULT_MODEL];

export type EmbeddingModel = (typeof MODELS)[ModelKey];
