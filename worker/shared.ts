import { SharedRoom, type SharedConnection } from "../src/net/shared/room";
import { PUBLIC_ROOM } from "../src/net/shared/protocol";

const CLOCK_MS = 1_000;

/**
 * One shared free-flight room, as a Durable Object. It relays as messages
 * arrive; its only clock is a slow one for silent players and held seats.
 * Started only while handling a request, as the runtime asks.
 */
export class SharedRoomObject {
  private room?: SharedRoom;
  private clock?: ReturnType<typeof setInterval>;

  constructor(
    readonly state: DurableObjectState,
    readonly env: unknown,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.searchParams.has("probe")) return Response.json({ free: !this.room || this.room.empty });
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected a WebSocket.", { status: 426 });
    }
    const code = url.searchParams.get("code") ?? "";
    this.room ??= new SharedRoom(code, Date.now(), code === PUBLIC_ROOM);
    const room = this.room;

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    server.accept();
    const connection: SharedConnection = {
      send: (message) => {
        try {
          server.send(JSON.stringify(message));
        } catch {
          // Already gone; the close handler tidies up.
        }
      },
      close: (closeCode, reason) => {
        try {
          server.close(closeCode, reason);
        } catch {
          // Already closed.
        }
      },
    };

    const id = room.join(connection, {
      name: url.searchParams.get("name") ?? "",
      airframe: url.searchParams.get("airframe"),
      livery: url.searchParams.get("livery"),
      base: url.searchParams.get("base"),
      session: url.searchParams.get("session")?.slice(0, 64) || undefined,
    }, Date.now());
    if (id) {
      server.addEventListener("message", (event) => {
        if (typeof event.data === "string") room.receive(connection, event.data, Date.now());
      });
      const dropped = () => room.disconnect(connection, Date.now());
      server.addEventListener("close", dropped);
      server.addEventListener("error", dropped);
      this.clock ??= setInterval(() => this.tick(), CLOCK_MS);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  private tick(): void {
    try {
      this.room?.advance(Date.now());
    } catch (error) {
      console.error("shared room clock", error);
    }
    if (!this.room || this.room.empty) {
      clearInterval(this.clock);
      this.clock = undefined;
      this.room = undefined;
    }
  }
}
