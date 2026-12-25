// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Starke Rauschunterdrückung für den Voice-Chat: ein kleines neuronales Netz
// (GTCRN, MIT) läuft als WebAssembly im Browser, der Ton verlässt das Gerät dafür nicht.
import { GtcrnWorkletNode, loadGtcrn } from "@sapphi-red/web-noise-suppressor";
import workletUrl from "@sapphi-red/web-noise-suppressor/gtcrnWorklet.js?url";
import wasmUrl from "@sapphi-red/web-noise-suppressor/gtcrn.wasm?url";

const SAMPLE_RATE = 48_000;
const START_LIMIT_MS = 5000;

let binary: Promise<ArrayBuffer> | null = null;

function loadBinary() {
  binary ??= loadGtcrn({ url: wasmUrl }).then((data) => {
    // Eine Fehlerseite statt der Datei würde sonst erst im Filter auffallen: als Stille
    if (!WebAssembly.validate(data)) throw new Error("Noise filter could not be loaded");
    return data;
  });
  binary.catch(() => (binary = null));
  return binary;
}

function limit<T>(job: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = window.setTimeout(() => reject(new Error("Noise filter timed out")), START_LIMIT_MS);
    job.then(resolve, reject).finally(() => window.clearTimeout(id));
  });
}

export class NoiseFilter {
  private node: GtcrnWorkletNode | null = null;
  private closed = false;

  private constructor(
    private readonly ctx: AudioContext,
    private readonly wasmBinary: ArrayBuffer,
  ) {
    // Handy-Anruf oder Ruhezustand hält den Ton an: danach weiter
    ctx.onstatechange = () => {
      if (!this.closed && ctx.state !== "running") void ctx.resume().catch(() => undefined);
    };
  }

  /** Wirft, wenn der Browser den Filter nicht ausführen kann. */
  static async create(): Promise<NoiseFilter> {
    const ctx = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: "interactive" });
    try {
      const [wasmBinary] = await limit(
        Promise.all([loadBinary(), ctx.audioWorklet.addModule(workletUrl), ctx.resume()]),
      );
      return new NoiseFilter(ctx, wasmBinary);
    } catch (err) {
      void ctx.close().catch(() => undefined);
      throw err;
    }
  }

  /** Mikrofon hinein, gefilterter Ton heraus. */
  connect(mic: MediaStream): MediaStream {
    const source = this.ctx.createMediaStreamSource(mic);
    const node = new GtcrnWorkletNode(this.ctx, { maxChannels: 1, wasmBinary: this.wasmBinary });
    node.channelCount = 1;
    node.channelCountMode = "explicit";
    const out = new MediaStreamAudioDestinationNode(this.ctx, { channelCount: 1 });
    source.connect(node).connect(out);
    this.node = node;
    return out.stream;
  }

  close() {
    this.closed = true;
    this.node?.destroy();
    void this.ctx.close().catch(() => undefined);
  }
}
