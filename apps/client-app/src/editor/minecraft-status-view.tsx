// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// Server-Status (Knoten "minecraftStatus") wie in der Web-Version. Die App
// fragt den Spielserver selbst ab (Rust: minecraft_ping, game_udp, game_tcp),
// ganz ohne LT4-Server – auch Server im eigenen Netz. SRV-Einträge werden
// hier nicht ausgewertet, dann den Port mit angeben.
import type { NodeViewProps } from "@tiptap/react";
import {
  type McErrorCode,
  type McStatusResult,
  MC_DEFAULT_PORT,
  combineMcEditions,
  emptyMcResult,
  firstBedrock,
  normalizeGameId,
  parseMcBedrockPong,
  parseMcJavaStatus,
  queryBedrockJoin,
  queryGame,
} from "@docmost/editor-ext";
import MinecraftStatusBlock, {
  type McFetch,
} from "../../../client/src/lt4/minecraft-status/minecraft-status-block";
import { gameIo, minecraft } from "../lib/native";

const cache = new Map<string, { at: number; result: McStatusResult }>();
const CODES: McErrorCode[] = ["invalid", "not_found", "blocked", "refused", "timeout", "protocol", "unavailable"];

async function ping(host: string, port: number, edition: "java" | "bedrock"): Promise<McStatusResult> {
  let result: McStatusResult;
  const raw = await minecraft.ping(host, port, edition);
  const meta = { host, port: raw.port, latencyMs: raw.latencyMs };
  if (edition === "bedrock") {
    result = parseMcBedrockPong(raw.text, meta);
  } else {
    let json: unknown = null;
    try {
      json = JSON.parse(raw.text);
    } catch {
      json = null;
    }
    result = parseMcJavaStatus(json, meta);
  }
  if (result.error) throw result.error;
  return result;
}

async function cached(key: string, force: boolean, load: () => Promise<McStatusResult>) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (force ? 5_000 : 20_000)) return hit.result;
  const result = await load();
  cache.set(key, { at: Date.now(), result });
  return result;
}

const errorOf = (e: unknown): McErrorCode =>
  CODES.includes(String(e) as McErrorCode) ? (String(e) as McErrorCode) : "unavailable";

const status: McFetch = async (a, force) => {
  const game = normalizeGameId(a.game);
  if (game !== "minecraft") {
    const port = Number(a.port) || 0;
    const queryPort = Number(a.queryPort) || 0;
    return cached(`${game}|${a.host}|${port}|${queryPort}`, force, () =>
      queryGame(game, { host: a.host, port, queryPort, io: gameIo(a.host) }),
    );
  }
  const one = (host: string, p: number, edition: "java" | "bedrock") => {
    const port = Number(p) || MC_DEFAULT_PORT[edition];
    return cached(`${edition}|${host}|${port}`, force, () =>
      (edition === "bedrock"
        ? firstBedrock(ping(host, port, edition), queryBedrockJoin(gameIo(host), host, port))
        : ping(host, port, edition)
      ).catch((e) => emptyMcResult(edition, host, port, errorOf(e))),
    );
  };
  if (a.edition !== "both") return one(a.host, a.port, a.edition === "bedrock" ? "bedrock" : "java");
  return combineMcEditions(
    ...(await Promise.all([one(a.host, a.port, "java"), one(a.host2 || a.host, a.port2, "bedrock")])),
  );
};

export default function MinecraftStatusView(props: NodeViewProps) {
  return <MinecraftStatusBlock {...props} fetchStatus={status} canEdit={props.editor.isEditable} />;
}
