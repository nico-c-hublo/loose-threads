// The choice of how much the page shows at once.
import { useLayoutEffect } from "react";
import { DENSITIES, readDensity } from "./density.ts";
import { useKept } from "./kept.ts";
import { useWords } from "./words.ts";

export function DensityChoice() {
  const { web } = useWords(),
    [density, keep] = useKept("density", readDensity);
  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-density", density);
  }, [density]);
  return (
    <fieldset className="density">
      <legend>{web.density}</legend>
      {DENSITIES.map((one) => (
        <label key={one}>
          <input type="radio" name="density" checked={one === density} onChange={() => keep(one)} />
          {web.densities[one]}
        </label>
      ))}
    </fieldset>
  );
}
