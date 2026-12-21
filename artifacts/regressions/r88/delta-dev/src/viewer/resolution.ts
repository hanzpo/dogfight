export interface FlightPixels {
  scenery: number;
  output: number;
}

/**
 * Adapt the drawing buffer without affecting the simulation clock. A single
 * long frame (shader compilation, tab switch) carries limited weight. Several
 * consecutive stalls need a quick response even when they last > 500 ms.
 */
export class AdaptiveResolution {
  scale = 1;
  frameTimeMs = 16;
  private last?: number;
  private samples = 0;
  private stalls = 0;
  private changeAfter = 0;
  private raiseAfter = 0;
  private sceneryLimit = 2;
  private detail = true;

  flightPixels(width: number, height: number, ratio: number): FlightPixels {
    const scenery = Math.min(ratio, this.sceneryLimit);
    // Keep aircraft sharp on small screens with a bounded pixel budget.
    // A second pass is only worth it if it adds appreciable detail.
    const focus = Math.min(1, Math.sqrt(450_000 / (width * height)));
    return { scenery, output: this.detail && focus > scenery * 1.15 ? focus : scenery };
  }

  pause() {
    this.last = undefined;
    this.samples = 0;
    this.stalls = 0;
  }

  sample(now: number, dpi: number, pinned: boolean, pixels?: FlightPixels): boolean {
    const previous = this.last;
    this.last = now;
    if (previous === undefined || now <= previous) return false;

    const delta = Math.min(100, now - previous);
    this.frameTimeMs += (delta - this.frameTimeMs) * .1;
    if (pinned) return false;
    this.samples++;
    this.stalls = delta >= 60 ? this.stalls + 1 : 0;

    const max = dpi >= 1.5 ? 1 : 1.5;
    const slow = this.samples >= 18 && this.frameTimeMs > 26 && now >= this.changeAfter;
    const fast = this.samples >= 90 && this.frameTimeMs < 17.5 && now >= this.raiseAfter;
    if (slow || this.stalls >= 3) {
      if (this.scale > .5) this.scale -= .25;
      else if (pixels && slow && this.frameTimeMs > 36) {
        // A dense display can still be drawing a full CSS pixel per pixel
        // at half scale. Drop scenery first, then the extra pass itself.
        if (pixels.scenery > .5) this.sceneryLimit = Math.max(.5, pixels.scenery - .25);
        else if (pixels.output > pixels.scenery) this.detail = false;
        else return false;
      } else return false;
      // Give the GPU time to settle before retrying an expensive setting.
      this.raiseAfter = now + 8000;
    } else if (fast) {
      if (!this.detail) this.detail = true;
      else if (this.sceneryLimit < 2) {
        this.sceneryLimit += .25;
        if (this.sceneryLimit >= Math.min(dpi, 2) * .5) this.sceneryLimit = 2;
      } else if (this.scale < max) this.scale += .25;
      else return false;
      this.raiseAfter = now + 1500;
    } else return false;

    this.changeAfter = now + 1100;
    this.frameTimeMs = 16;
    this.pause();
    return true;
  }
}
