// What is chosen once and then left alone, in a window of its own: the settings of the notebook, which its server
// writes, and how much the page shows at once, which this browser keeps. The first time, only those of the notebook.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  LONGEST_COMMAND,
  LONGEST_MACHINE,
  MODELS,
  MODEL_NAMES,
  WHO_FILES,
  WHO_TICKS,
  commandIn,
  machineIn,
} from "../../src/settings.ts";
import type { Settings } from "../../src/settings.ts";
import type { Reply, Snapshot } from "../../src/snapshot.ts";
import { LANGS, isLang } from "../../src/strings/index.ts";
import type { Lang } from "../../src/strings/index.ts";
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

// It has the keyboard first. The first choice would: an arrow or the space bar would then make another one by surprise.
function Title({ children }: { children: string }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  return (
    <h2 ref={title} tabIndex={-1}>
      {children}
    </h2>
  );
}

const LANG_CODES = Object.keys(LANGS).filter(isLang);

type Among<T extends string> = {
  name: string;
  label: string;
  all: readonly T[];
  names: Record<T, string>;
  chosen: T;
  choose: (one: T) => void;
  children?: ReactNode; // what the one that is chosen means
};
function Choice<T extends string>({ name, label, all, names, chosen, choose, children }: Among<T>) {
  const about = useId();
  return (
    <fieldset aria-describedby={children ? about : undefined}>
      <legend>{label}</legend>
      <div className="choices">
        {all.map((one) => (
          <label key={one}>
            <input type="radio" name={name} checked={one === chosen} onChange={() => choose(one)} />
            {names[one]}
          </label>
        ))}
      </div>
      {children && <p id={about}>{children}</p>}
    </fieldset>
  );
}

type Chosen = { settings: Settings; change: (changes: Partial<Settings>) => void };
const LangChoice = ({ settings, change }: Chosen) => (
  <Choice
    name="lang"
    label={useWords().web.language}
    all={LANG_CODES}
    names={LANGS}
    chosen={settings.lang}
    choose={(lang) => change({ lang })}
  />
);
function FilingChoice({ settings, change }: Chosen) {
  const { web } = useWords(),
    { filing: who, filingModel: model } = settings,
    about = web.aboutFiling[who];
  return (
    <>
      <Choice
        name="filing"
        label={web.filing}
        all={WHO_FILES}
        names={web.whoFiles}
        chosen={who}
        choose={(filing) => change({ filing })}
      >
        {typeof about === "string" ? about : about(MODEL_NAMES[model])}
      </Choice>
      {who !== "off" && (
        <Choice
          name="model"
          label={web.filingModel}
          all={MODELS}
          names={MODEL_NAMES}
          chosen={model}
          choose={(filingModel) => change({ filingModel })}
        >
          {web.aboutModels[model]}
        </Choice>
      )}
    </>
  );
}
function TickingChoice({ settings, change, tally }: Chosen & Pick<Snapshot, "tally">) {
  const { web } = useWords(),
    { ticking } = settings,
    { right, wrong, inARow } = tally;
  return (
    <Choice
      name="ticking"
      label={web.ticking}
      all={WHO_TICKS}
      names={web.whoTicks}
      chosen={ticking}
      choose={(ticking) => change({ ticking })}
    >
      {web.aboutTicking[ticking]} {web.tally(right, wrong, inARow)}
    </Choice>
  );
}
type Typed = { value: string; type: (value: string) => void; children?: ReactNode };
type Field = Typed & { label: string; about: string; longest: number; placeholder?: string };
function TextField({ label, about, longest, placeholder, value, type, children }: Field) {
  const id = useId();
  return (
    <div className="named">
      <label htmlFor={id}>{label}</label>
      <div className="noting">
        <input
          id={id}
          aria-describedby={`${id}-about`}
          maxLength={longest}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(event) => type(event.target.value)}
        />
        {children}
      </div>
      <p id={`${id}-about`}>{about}</p>
    </div>
  );
}
function MachineField(typed: Typed) {
  const { web } = useWords();
  return (
    <TextField {...typed} label={web.machine} about={web.aboutMachine} longest={LONGEST_MACHINE} />
  );
}
function CommandField(typed: Typed) {
  const { web } = useWords();
  return (
    <TextField
      {...typed}
      label={web.claudeCommand}
      about={web.aboutClaudeCommand}
      longest={LONGEST_COMMAND}
      placeholder="claude"
    />
  );
}

type Shown = {
  now: Snapshot;
  save: (changes: Partial<Settings>) => Promise<Reply>;
  close: () => void;
};
// Where the notebook is, and which sessions are its own: that is for the file to say.
function Whose({ now }: Pick<Shown, "now">) {
  const { web } = useWords();
  return <p>{web.whose(now.home, now.claudeDir)}</p>;
}

// Each choice is saved at once, but what is typed, which takes several letters.
type Kept = Shown & { density: Density; keep: (density: Density) => void };
export function SettingsWindow({ now, save, close, density, keep }: Kept) {
  const { web } = useWords(),
    { settings } = now,
    [machine, type] = useState(settings.machine),
    [command, typeCommand] = useState(settings.claudeCommand ?? ""),
    [trouble, tell] = useState("");
  const named = machineIn(machine),
    isSame = !named || named === settings.machine,
    started = commandIn(command),
    isKept = started === undefined || started === settings.claudeCommand;
  async function change(changes: Partial<Settings>): Promise<void> {
    const { ok, said } = await save(changes);
    tell(ok ? "" : said);
  }
  return (
    <Window name="settings" label={web.settings} close={close}>
      <Title>{web.settings}</Title>
      <h3>{web.thisNotebook}</h3>
      <Whose now={now} />
      <LangChoice settings={settings} change={(one) => void change(one)} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (isSame) return;
          type(named); // as it is written
          void change({ machine: named });
        }}
      >
        <MachineField value={machine} type={type}>
          <button className="main" aria-disabled={isSame}>
            {web.save}
          </button>
        </MachineField>
      </form>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (started === undefined || isKept) return;
          typeCommand(started ?? ""); // as it is written
          void change({ claudeCommand: started });
        }}
      >
        <CommandField value={command} type={typeCommand}>
          <button className="main" aria-disabled={isKept}>
            {web.save}
          </button>
        </CommandField>
      </form>
      <FilingChoice settings={settings} change={(one) => void change(one)} />
      <TickingChoice {...{ settings }} tally={now.tally} change={(one) => void change(one)} />
      {trouble && <p role="alert">{trouble}</p>}
      <h3>{web.thisBrowser}</h3>
      <Choice
        name="density"
        label={web.density}
        all={DENSITIES}
        names={web.densities}
        chosen={density}
        choose={keep}
      />
    </Window>
  );
}

// For a notebook that has no settings yet. Nothing is written until the person has said so, and the page is in the
// language that they choose here meanwhile.
type Proposed = Shown & { lang: Lang; propose: (lang: Lang) => void };
export function SetupWindow({ now, save, close, lang, propose }: Proposed) {
  const { web } = useWords(),
    [draft, edit] = useState(now.settings),
    [trouble, tell] = useState(""),
    [isSaving, wait] = useState(false),
    [command, typeCommand] = useState(now.settings.claudeCommand ?? ""),
    started = commandIn(command),
    isStuck = isSaving || !machineIn(draft.machine) || started === undefined,
    settings = { ...draft, lang };
  function change({ lang: other, ...changes }: Partial<Settings>): void {
    if (other) propose(other);
    edit({ ...draft, ...changes });
  }
  async function start(): Promise<void> {
    if (isStuck || started === undefined) return;
    wait(true);
    const { ok, said } = await save({ ...settings, claudeCommand: started });
    if (ok) return close();
    tell(said);
    wait(false);
  }
  return (
    <Window name="settings" label={web.welcome} close={close}>
      <Title>{web.welcome}</Title>
      <p>{web.notSetUp}</p>
      <Whose now={now} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void start();
        }}
      >
        <LangChoice {...{ settings, change }} />
        <MachineField value={draft.machine} type={(machine) => change({ machine })} />
        <CommandField value={command} type={typeCommand} />
        <FilingChoice {...{ settings, change }} />
        <div className="ending">
          {trouble && <p role="alert">{trouble}</p>}
          <button className="main" aria-disabled={isStuck}>
            {web.start}
          </button>
        </div>
      </form>
    </Window>
  );
}
