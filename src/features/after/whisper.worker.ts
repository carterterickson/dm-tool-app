// Free speech-to-text in the browser: Whisper (base, English) through transformers.js.
// The model (~80 MB) downloads once from Hugging Face and the browser keeps it.
import { pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

const MODEL = "onnx-community/whisper-base.en";
let asr: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

type In = { id: number; audio: Float32Array };
type Out = { id: number; text?: string; error?: string } | { progress: number; file?: string } | { ready: string };

const post = (m: Out) => (self as unknown as Worker).postMessage(m);

async function load() {
  const gpu = "gpu" in navigator && !!(await (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu?.requestAdapter().catch(() => null));
  const make = (device: "webgpu" | "wasm") =>
    pipeline("automatic-speech-recognition", MODEL, {
      device,
      dtype: device === "webgpu" ? "fp32" : "q8",
      progress_callback: (p: { status: string; progress?: number; file?: string }) => {
        if (p.status === "progress" && typeof p.progress === "number") post({ progress: p.progress, file: p.file });
      },
    }) as Promise<AutomaticSpeechRecognitionPipeline>;
  const pipe = await (gpu ? make("webgpu").catch(() => make("wasm")) : make("wasm"));
  post({ ready: gpu ? "webgpu" : "wasm" });
  return pipe;
}

self.onmessage = async (e: MessageEvent<In>) => {
  const { id, audio } = e.data;
  try {
    asr ??= load();
    const pipe = await asr;
    const out = await pipe(audio, { chunk_length_s: 30, stride_length_s: 5 });
    const text = (Array.isArray(out) ? out.map((o) => o.text).join(" ") : out.text).trim();
    post({ id, text });
  } catch (err) {
    asr = null;
    post({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
