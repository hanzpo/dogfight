interface Point { x: number; y: number }

const separation = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Only pointers that began on the sky or camera are admitted. Stick,
 * throttle and button fingers are independent even if they cross the sky. */
export class CameraTouches {
  private readonly contacts = new Map<number, Point>();
  private lastTap?: Point & { time: number };
  private started = 0;
  private camera = false;
  private moved = false;
  private pinched = false;

  start(id: number, point: Point, time: number, camera = false) {
    if (this.contacts.has(id) || this.contacts.size >= 2) return false;
    if (!this.contacts.size) {
      this.started = time;
      this.camera = camera;
      this.moved = this.pinched = false;
    } else {
      this.pinched = true;
      this.lastTap = undefined;
    }
    this.contacts.set(id, point);
    return true;
  }

  move(id: number, point: Point) {
    const previous = this.contacts.get(id);
    if (!previous) return;
    if (this.contacts.size === 2) {
      const [a, b] = this.contacts.values();
      const other = previous === a ? b! : a!;
      this.contacts.set(id, point);
      // The lower bound keeps the zoom finite even if the fingers cross.
      const zoom = Math.max(24, separation(previous, other)) / Math.max(24, separation(point, other));
      return {
        zoom,
        from: { x: (previous.x + other.x) / 2, y: (previous.y + other.y) / 2 },
        to: { x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 },
      };
    }
    if (this.pinched || (!this.moved && separation(point, previous) < 6)) return;
    this.contacts.set(id, point);
    this.moved = true;
    return { dx: point.x - previous.x, dy: point.y - previous.y };
  }

  end(id: number, time: number, completed: boolean) {
    const point = this.contacts.get(id);
    if (!point) return;
    this.contacts.delete(id);
    if (this.contacts.size) return;
    const tap = this.lastTap;
    this.lastTap = undefined;
    if (!completed || this.pinched || this.moved) return "release";
    if (this.camera) return "cycle";
    if (time - this.started > 300) return "release";
    if (tap && time - tap.time <= 330 && separation(tap, point) <= 30) return "reset";
    this.lastTap = { ...point, time };
    return "release";
  }

  cancel() {
    this.contacts.clear();
    this.lastTap = undefined;
  }
}
