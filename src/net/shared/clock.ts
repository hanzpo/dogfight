/** Pings kept to pick the best reading from: the one with the shortest round trip. */
const KEEP = 8;
/** Past this the estimate is wrong, not drifting: jump to it. */
const JUMP_MS = 250;
/** How far one ping may move the clock, so moving pictures never lurch. */
const SLEW_MS = 4;

/**
 * The room's clock as seen from here: the room's milliseconds minus this
 * machine's, from pings. A reading is the room's time half a round trip ago;
 * the reading from the fastest recent round trip is the most trustworthy.
 */
export class RoomClock {
  private offset?: number;
  private readonly readings: Array<{ rtt: number; offset: number }> = [];
  rttMs = 100;

  get synced(): boolean {
    return this.offset !== undefined;
  }

  /** A reading with no round trip to go with it, as a first guess until the first pong. */
  start(roomMs: number, localMs: number): void {
    this.offset = roomMs + this.rttMs / 2 - localMs;
    this.readings.length = 0;
  }

  pong(sentAt: number, roomMs: number, localMs: number): void {
    const rtt = Math.max(0, localMs - sentAt);
    this.rttMs = this.rttMs * 0.8 + rtt * 0.2;
    this.readings.push({ rtt, offset: roomMs + rtt / 2 - localMs });
    if (this.readings.length > KEEP) this.readings.shift();
    let best = this.readings[0]!;
    for (const reading of this.readings) if (reading.rtt < best.rtt) best = reading;
    if (this.offset === undefined || this.readings.length === 1 || Math.abs(best.offset - this.offset) > JUMP_MS) {
      this.offset = best.offset;
    } else {
      this.offset += Math.max(-SLEW_MS, Math.min(SLEW_MS, best.offset - this.offset));
    }
  }

  now(localMs: number): number {
    return localMs + (this.offset ?? 0);
  }
}
