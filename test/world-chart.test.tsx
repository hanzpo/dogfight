import { renderToStaticMarkup as render } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BASE } from "../src/sim/airfield";
import { AIRBASES, baseById, designators, WORLD } from "../src/sim/world";
import { BaseMarks } from "../src/ui/components/AirportDiagram";
import { chartLabels, frameChart, MAX_SPAN, onChart, scale } from "../src/ui/flightChart";

const size = {width:1300, height:880};

describe("world chart", () => {
  it("names every base at overview scale", () => {
    const view = frameChart(WORLD, MAX_SPAN * .9);
    const k = scale(view, size);
    const {airport} = chartLabels(size, [], undefined, onChart(view, size, BASE), k);
    expect(airport.map(a => a.text).sort()).toEqual(AIRBASES.map(b => b.name).sort());
  });

  it("labels both runway ends of an outlying base", () => {
    const ellis = baseById("ellis");
    const view = frameChart(ellis, 5000);
    const {airport} = chartLabels(size, [], undefined, onChart(view, size, BASE), scale(view, size));
    expect(airport.map(a => a.text)).toEqual(expect.arrayContaining([...designators(ellis), "Port Ellis"]));
  });

  it("draws a symbol for each base by side", () => {
    const overview = render(<svg><BaseMarks base={{x:0, y:0}} k={.01} sides={{corran:"blue", gull:"red"}}/></svg>);
    expect(overview.match(/<rect/g)).toHaveLength(2);
    expect(overview.match(/<path d="M0 -9.5/g)).toHaveLength(2);
    expect(overview.match(/<circle/g)).toHaveLength(2 * (AIRBASES.length - 2));
    const close = render(<svg><BaseMarks base={{x:0, y:0}} k={.2}/></svg>);
    expect(close.match(/rotate\(/g)).toHaveLength(AIRBASES.length - 1);
  });
});
