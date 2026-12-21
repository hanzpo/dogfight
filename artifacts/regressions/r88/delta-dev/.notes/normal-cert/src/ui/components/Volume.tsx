export function Volume({volume, setVolume}: {volume: number; setVolume: (n: number) => void}) {
  return <label className="flight-setting">
    Sound
    <input aria-label="Sound volume" type="range" min="0" max="100" value={volume}
      onChange={event => setVolume(event.currentTarget.valueAsNumber)} />
    <output>{volume ? volume + "%" : "Off"}</output>
  </label>;
}

