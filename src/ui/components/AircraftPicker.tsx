import { COMBAT_AIRFRAME_IDS, type AirframeId } from "../../sim/airframes";
import { CaretDown, Check } from "@phosphor-icons/react";
import { aircraftCard } from "../aircraftStats";
import { useEffect, useRef } from "react";

/**
 * The hangar: every jet as a tile, and what the chosen one is good at.
 *
 * The tiles are radio buttons underneath, so a keyboard moves through them
 * with the arrow keys and a screen reader hears the name and position of the selected jet.
 */
export function AircraftPicker({ value, onChange, strip = false, roster = COMBAT_AIRFRAME_IDS }: {
  roster?: readonly AirframeId[];
  value: AirframeId;
  onChange: (id: AirframeId) => void;
  strip?: boolean;
}) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (strip && row.current?.clientWidth) row.current.querySelector("input:checked")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [strip, value]);
  return (
    <fieldset className={strip ? "hangar aircraft-strip" : "hangar"}>
      <legend>Aircraft</legend>
      <div className="hangar-grid" ref={row}>
        {roster.map((id) => {
          const card = aircraftCard(id);
          return (
            <label key={id} className="hangar-tile">
              <input
                type="radio"
                name="aircraft"
                value={id}
                checked={id === value}
                onChange={() => onChange(id)}
              />
              <span className="hangar-face">
                <img src={`/previews/${id}.webp`} alt="" draggable={false} />
                {!strip && id === value && <Check weight="bold" aria-hidden />}
                <span className="hangar-name" aria-hidden>
                  {card.short}
                </span>
                <span className="visually-hidden">{card.name}</span>
              </span>
            </label>
          );
        })}
      </div>

      {!strip && (
        <details className="hangar-detail">
          <summary>Aircraft specs <CaretDown aria-hidden /></summary>
          <AircraftDetails value={value} />
        </details>
      )}
    </fieldset>
  );
}

export function AircraftDetails({ value }: { value: AirframeId }) {
  const chosen = aircraftCard(value);
  return (
    <>
        <div className="hangar-detail-head" aria-live="polite">
          <span className="hangar-role">{chosen.role}</span>
          <span className="hangar-arms">
            {chosen.configuration}
          </span>
        </div>
        <dl className="hangar-stats">
          {chosen.stats.map((stat) => (
            <div key={stat.label} title={stat.detail}>
              <dt>{stat.label}</dt>
              <dd>
                <span className="hangar-bar" aria-hidden>
                  <span style={{ width: `${Math.round(stat.value * 100)}%` }} />
                </span>
                <span className="visually-hidden">
                  {Math.round(stat.value * 10)} out of 10. {stat.detail}.
                </span>
              </dd>
            </div>
          ))}
        </dl>
    </>
  );
}
