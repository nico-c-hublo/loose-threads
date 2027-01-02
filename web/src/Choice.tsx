// A few choices beside one another in a window, one of which is the one that is so.
import { useId } from "react";
import type { ComponentType, ReactNode } from "react";

type Icon = ComponentType<{ "aria-hidden": "true" }>;
type Among<T extends string> = {
  name: string;
  label: string;
  all: readonly T[];
  names: Record<T, string>;
  icons?: Record<T, Icon>;
  chosen: T;
  choose: (one: T) => void;
  trouble?: string; // why it stays as it was
  children?: ReactNode; // what the one that is chosen means
};
export function Choice<T extends string>(shown: Among<T>) {
  const { name, label, all, names, icons, chosen, choose, trouble, children } = shown,
    about = useId();
  return (
    <fieldset aria-describedby={children ? about : undefined}>
      <legend>{label}</legend>
      <div className="choices">
        {all.map((one) => {
          const Icon: Icon | undefined = icons?.[one];
          return (
            <label key={one}>
              <input
                type="radio"
                name={name}
                checked={one === chosen}
                onChange={() => choose(one)}
              />
              {Icon && <Icon aria-hidden="true" />}
              {names[one]}
            </label>
          );
        })}
      </div>
      {trouble && <p role="alert">{trouble}</p>}
      {children && <p id={about}>{children}</p>}
    </fieldset>
  );
}
