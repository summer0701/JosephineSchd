import React, { act } from "react";
import { createRoot } from "react-dom/client";
import FloatingScore from "./FloatingScore";

jest.mock("@remotion/player", () => ({
  Player: ({ inputProps }) => <div data-score={inputProps.score} data-gain={inputProps.gain} />,
}));

let host, root;
const render = (score, attempts) => act(async () => {
  root.render(<FloatingScore score={score} attempts={attempts} />);
});

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.useFakeTimers();
  host = document.createElement("div");
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
  delete window.matchMedia;
  delete global.IS_REACT_ACT_ENVIRONMENT;
});

test("restored scores stay quiet and consecutive increases restart the fanfare", async () => {
  await render(25, 2);
  expect(host.querySelector(".score-burst")).toBeNull();
  await render(30, 3);
  expect(host.querySelector('[data-score="30"]').dataset.gain).toBe("5");
  act(() => jest.advanceTimersByTime(1000));
  await render(42, 4);
  act(() => jest.advanceTimersByTime(1000));
  expect(host.querySelector('[data-score="42"]').dataset.gain).toBe("12");
  act(() => jest.advanceTimersByTime(1000));
  await render(42, 5);
  expect(host.textContent).toContain("5회");
  expect(host.querySelector(".score-burst")).toBeNull();
  await render(38, 6);
  expect(host.querySelector(".score-burst")).toBeNull();
});

test("reduced motion uses a static gain", async () => {
  window.matchMedia = () => ({ matches: true });
  await render(0);
  await render(75);
  expect(host.querySelector(".score-gain").textContent).toBe("+75점");
  expect(host.querySelector("[data-score]")).toBeNull();
});
