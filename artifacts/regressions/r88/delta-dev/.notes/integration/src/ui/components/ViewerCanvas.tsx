import { useEffect, useRef, type RefObject } from "react";
import { DogfightViewer, type ViewerSnapshot } from "../../viewer";

export function ViewerCanvas({
  sortie = false,
  paused = false,
  aftermath,
  snapshotRef,
  followId,
  onReady,
}: {
  sortie?: boolean;
  paused?: boolean;
  aftermath?: "watch" | "hold";
  snapshotRef: RefObject<ViewerSnapshot | undefined>;
  followId: string;
  onReady?: (viewer: DogfightViewer) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<DogfightViewer>(undefined);
  const still = useRef(paused);
  still.current = paused;
  const watching = useRef(aftermath);
  watching.current = aftermath;
  const ready = useRef(onReady);
  ready.current = onReady;

  useEffect(() => {
    if (!host.current) return;
    const instance = new DogfightViewer(host.current, sortie);
    viewer.current = instance;
    let frame = 0;
    let first = true;
    const loop = () => {
      if (first) {
        first = false;
        ready.current?.(instance);
      }
      // The snapshot names the actual aircraft. The viewer loads just
      // those models while the rest of the scene is already available.
      const snapshot = snapshotRef.current;
      if (snapshot) instance.render(snapshot, watching.current, still.current);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      instance.dispose();
      viewer.current = undefined;
    };
  }, [snapshotRef, sortie]);

  useEffect(() => {
    viewer.current?.setFollow(followId);
  }, [followId]);

  return <div id="viewport" ref={host} />;
}
