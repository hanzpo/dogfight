import { useEffect, useState } from "react";

// Check the shell only after a lazy import has failed. Never poll in flight
// or swap modules from two builds in the same document.
async function hasNewBuild(signal: AbortSignal) {
  const script = 'script[type="module"][src^="/assets/"]';
  const entry = document.querySelector(script)?.getAttribute("src");
  if (!entry) return false;
  const response = await fetch("/", {cache:"no-store",signal});
  if (!response.ok) return false;
  const shell = new DOMParser().parseFromString(await response.text(),"text/html");
  const latest = shell.querySelector(script)?.getAttribute("src");
  if (signal.aborted || !latest || latest === entry) return false;
  // An edge can briefly answer with the same stale file after reloading.
  // Limit recovery to one automatic attempt even in that case.
  const key = "dogfight.last-build-retry";
  const last = Number(sessionStorage.getItem(key));
  if (Date.now() - last < 60_000) return false;
  sessionStorage.setItem(key,String(Date.now()));
  return true;
}

/** Only mounted at a route boundary or before a flight has begun. */
export function ScreenUnavailable() {
  const [checking,setChecking] = useState(true);
  useEffect(()=>{
    const check = new AbortController();
    const timeout = window.setTimeout(()=>{ check.abort(); setChecking(false); },3500);
    hasNewBuild(check.signal).catch(()=>false).then(updated=>{
      if (check.signal.aborted) return;
      clearTimeout(timeout);
      if (updated) location.reload();
      else setChecking(false);
    });
    return () => { check.abort(); clearTimeout(timeout); };
  },[]);
  return <div className="load-retry" role="status">
    {checking ? "Loading…" : <>
      <p>Couldn’t load this screen.</p>
      <button className="primary" onClick={()=>location.reload()}>Try again</button>
      <a href="/">Hangar</a>
    </>}
  </div>;
}

export function unavailable(error: unknown) {
  console.warn("Could not load a screen",error);
  return {default:ScreenUnavailable};
}
