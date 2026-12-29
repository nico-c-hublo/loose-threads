// What is chosen once and then left alone, in a window of its own: how much the page shows at once. It also says
// which notebook this is.
import { useLayoutEffect } from "react";
import type { Snapshot } from "../../src/snapshot.ts";
import { DENSITIES, readDensity } from "./density.ts";
import type { Density } from "./density.ts";
import { useKept } from "./kept.ts";
import { Window } from "./Window.tsx";
import { useWords } from "./words.ts";

// The page has to know it, whether the window is there or not.
export function useDensity(): [density: Density, keep: (density: Density) => void] {
  const [density, keep] = useKept("density", readDensity);
  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-density", density);
  }, [density]);
  return [density, keep];
}

type Shown = {
  density: Density;
  keep: (density: Density) => void;
  home: Snapshot["home"]; // the folder of the notebook
  close: () => void;
};
export function Settings({ density, keep, home, close }: Shown) {
  const { web } = useWords();
  return (
    <Window name="settings" label={web.settings} close={close}>
      <h2>{web.settings}</h2>
      <fieldset>
        <legend>{web.density}</legend>
        <div className="choices">
          {DENSITIES.map((one) => (
            <label key={one}>
              <input
                type="radio"
                name="density"
                checked={one === density}
                onChange={() => keep(one)}
              />
              {web.densities[one]}
            </label>
          ))}
        </div>
      </fieldset>
      <h3>{web.notebook}</h3>
      <p>{home}</p>
    </Window>
  );
}
