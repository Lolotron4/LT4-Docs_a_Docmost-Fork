// LT4-Fork: eigenständige Implementierung (AGPL-3.0). Kein Docmost-Enterprise-Code.
// "Verbindung testen": Antworten STUN und TURN diesem Gerät?

type Result = "ok" | "failed" | "off";

const TIMEOUT_MS = 8000;

/** Sammelt Verbindungswege und wartet auf einen der gesuchten Art. */
async function gathers(server: RTCIceServer, type: "srflx" | "relay"): Promise<boolean> {
  const pc = new RTCPeerConnection({
    iceServers: [server],
    iceTransportPolicy: type === "relay" ? "relay" : "all",
  });
  try {
    return await new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => resolve(false), TIMEOUT_MS);
      const done = (ok: boolean) => {
        window.clearTimeout(timer);
        resolve(ok);
      };
      let error = false;
      pc.onicecandidateerror = () => (error = true);
      pc.onicecandidate = (e) => {
        // STUN antwortet, aber das Gerät hat die öffentliche Adresse selbst: kein eigener Weg
        if (!e.candidate) done(type === "srflx" && !error);
        else if (e.candidate.type === type) done(true);
      };
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .catch(() => done(false));
    });
  } finally {
    pc.onicecandidate = pc.onicecandidateerror = null;
    pc.close();
  }
}

export async function testIceServers(servers: RTCIceServer[]) {
  const run = async (server: RTCIceServer | undefined, type: "srflx" | "relay"): Promise<Result> =>
    !server ? "off" : (await gathers(server, type)) ? "ok" : "failed";
  // TURN-Server haben Zugangsdaten, STUN-Server nicht
  const [stun, turn] = await Promise.all([
    run(servers.find((s) => !s.credential), "srflx"),
    run(servers.find((s) => s.credential), "relay"),
  ]);
  return { stun, turn };
}
