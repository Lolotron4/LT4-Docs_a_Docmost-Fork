// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
/**
 * Abgeschotteter Worker für den Code-Block (Sicherheitsbericht v1.30.0, Punkt 1).
 *
 * Der Worker läuft nicht mehr auf der Herkunft von LT4-Docs, sondern in einem
 * unsichtbaren <iframe sandbox="allow-scripts"> mit eigener, leerer Herkunft.
 * Code darin kann darum weder mit dem Login-Cookie die API aufrufen noch
 * Speicher, Cache oder IndexedDB von LT4-Docs lesen oder verändern. Die Seite
 * spricht nur per postMessage mit dem Rahmen, der Rahmen mit dem Worker.
 *
 * Der Worker wird im Rahmen über eine data:-Adresse als Modul gestartet (eine
 * leere Herkunft darf keine Worker von fremden Adressen starten, und
 * Modul-Worker aus blob:-Adressen lehnt Chromium dort ab) und lädt die
 * eigentliche Worker-Datei nach. Python und die Compiler holt er von LT4-Docs per CORS (der Server
 * schickt dafür Access-Control-Allow-Origin: * bei statischen Dateien) – ohne
 * Cookies. Von Web und LT4-Docs-App genutzt (nur relative Importe).
 */

/** Was code-runner.ts von einem Worker braucht. */
export type WorkerLike = {
  postMessage: (msg: any) => void;
  terminate: () => void;
  onmessage: ((ev: { data: any }) => void) | null;
  onerror: ((ev: { message: string; preventDefault?: () => void }) => void) | null;
};

/** Läuft im Rahmen: startet den Worker und reicht Nachrichten durch. */
function frameScript(token: string) {
  const t = JSON.stringify(token);
  return `<!doctype html><meta charset="utf-8"><script>(function(){var T=${t};var P=window.parent;var w=null;var q=[];function up(m){m.lt4sb=T;try{P.postMessage(m,"*")}catch(e){}}window.addEventListener("message",function(ev){if(ev.source!==P)return;var d=ev.data;if(!d||d.lt4sb!==T)return;if(d.kind==="init"&&!w){try{var u="data:text/javascript,"+encodeURIComponent("import "+JSON.stringify(d.url)+";");w=new Worker(u,{type:"module"});w.onmessage=function(e){up({kind:"msg",data:e.data})};w.onerror=function(e){if(e&&e.preventDefault)e.preventDefault();up({kind:"error",message:String(e&&e.message||"Worker-Fehler")})};while(q.length)w.postMessage(q.shift())}catch(e){up({kind:"error",message:String(e&&e.message||e)})}}else if(d.kind==="post"){if(w)w.postMessage(d.data);else q.push(d.data)}});up({kind:"ready"})})();</script>`;
}

function newToken() {
  const a = new Uint32Array(4);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => n.toString(36)).join("");
}

/**
 * Startet den Worker `workerUrl` abgeschottet, immer als Modul-Worker wie
 * vorher (Pyodide läuft nur dort).
 */
export function createSandboxedWorker(workerUrl: string): WorkerLike {
  const token = newToken();
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("aria-hidden", "true");
  frame.setAttribute("title", "LT4 Code-Sandbox");
  frame.tabIndex = -1;
  Object.assign(frame.style, {
    position: "fixed",
    left: "-12000px",
    top: "0",
    width: "1px",
    height: "1px",
    border: "0",
    visibility: "hidden",
  });

  let ready = false;
  let closed = false;
  const pending: any[] = [];

  const api: WorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage(msg: any) {
      if (closed) return;
      if (!ready) pending.push(msg);
      else send({ kind: "post", data: msg });
    },
    terminate() {
      if (closed) return;
      closed = true;
      window.removeEventListener("message", handler);
      // Mit dem Rahmen verschwindet auch sein Worker
      frame.remove();
    },
  };

  function send(m: any) {
    m.lt4sb = token;
    // Der Rahmen hat keine benennbare Herkunft, darum "*"; er gehört aber
    // sicher uns (srcdoc, keine Navigation erlaubt).
    frame.contentWindow?.postMessage(m, "*");
  }

  function handler(ev: MessageEvent) {
    if (closed || ev.source !== frame.contentWindow) return;
    const d = ev.data;
    if (!d || d.lt4sb !== token) return;
    if (d.kind === "ready") {
      if (ready) return;
      ready = true;
      send({ kind: "init", url: workerUrl });
      for (const m of pending.splice(0)) send({ kind: "post", data: m });
    } else if (d.kind === "msg") {
      api.onmessage?.({ data: d.data });
    } else if (d.kind === "error") {
      api.onerror?.({ message: String(d.message ?? "Worker-Fehler") });
    }
  }

  window.addEventListener("message", handler);
  frame.srcdoc = frameScript(token);
  document.body.appendChild(frame);
  return api;
}

/**
 * Im Entwicklungsmodus (pnpm dev) und in der LT4-Docs-App (Tauri) läuft der
 * Worker weiter direkt: Der Vite-Entwicklungsserver und das eigene Protokoll
 * der App beantworten keine Anfragen von leerer Herkunft, und die App hat
 * keine Server-Sitzung im Browser.
 */
export function sandboxAvailable() {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  // Vite-Entwicklungsserver erlaubt keine Anfragen von leerer Herkunft (CORS)
  if (import.meta.env.DEV && !(window as any).__LT4_SANDBOX_DEV__) return false;
  if ("__TAURI_INTERNALS__" in window || "__TAURI__" in window) return false;
  return window.location.protocol === "https:" || window.location.protocol === "http:";
}
