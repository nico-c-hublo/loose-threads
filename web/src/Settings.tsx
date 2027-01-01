// What is chosen once and then left alone, in a window of its own: the settings of the notebook, which its server
// writes, and how much the page shows at once, which this browser keeps. The first time, only those of the notebook.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import {
  LONGEST_COMMAND,
  LONGEST_MACHINE,
  LONGEST_NAME,
  MODELS,
  MODEL_NAMES,
  SYNCS,
  WHO_FILES,
  WHO_TICKS,
  commandIn,
  machineIn,
  nameIn,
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
  trouble?: string; // why it stays as it was
  children?: ReactNode; // what the one that is chosen means
};
function Choice<T extends string>(shown: Among<T>) {
  const { name, label, all, names, chosen, choose, trouble, children } = shown,
    about = useId();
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
      {trouble && <p role="alert">{trouble}</p>}
      {children && <p id={about}>{children}</p>}
    </fieldset>
  );
}

// `troubleWith` says why a setting stays as it was, "" when it doesn't: where it is, as the window can be longer than the
// screen.
type Chosen = {
  settings: Settings;
  change: (changes: Partial<Settings>) => void;
  troubleWith: (setting: keyof Settings) => string;
};
const LangChoice = ({ settings, change, troubleWith }: Chosen) => (
  <Choice
    name="lang"
    label={useWords().web.language}
    all={LANG_CODES}
    names={LANGS}
    chosen={settings.lang}
    choose={(lang) => change({ lang })}
    trouble={troubleWith("lang")}
  />
);
function FilingChoice({ settings, change, troubleWith }: Chosen) {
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
        trouble={troubleWith("filing")}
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
          trouble={troubleWith("filingModel")}
        >
          {web.aboutModels[model]}
        </Choice>
      )}
    </>
  );
}
const ENOUGH = 100; // times that it was right in a row, before it can be left alone
type Counted = Chosen & Pick<Snapshot, "tally">;
function TickingChoice({ settings, change, troubleWith, tally }: Counted) {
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
      trouble={troubleWith("ticking")}
    >
      {web.aboutTicking[ticking]} {web.tally(right, wrong, inARow)}{" "}
      {web.adviceOnTicking[ticking](inARow >= ENOUGH)}
    </Choice>
  );
}
function SyncChoice({ settings: { sync }, change, troubleWith }: Chosen) {
  const { web } = useWords();
  return (
    <Choice
      name="sync"
      label={web.sync}
      all={SYNCS}
      names={web.syncs}
      chosen={sync}
      choose={(chosen) => change({ sync: chosen })}
      trouble={troubleWith("sync")}
    >
      {web.aboutSync[sync]}
    </Choice>
  );
}
type Typed = {
  value: string;
  type: (value: string) => void;
  trouble: string; // why it can't be kept as it is typed, or why it wasn't
  children?: ReactNode;
};
type Field = Typed & { label: string; about: string; longest: number; placeholder?: string };
function TextField(shown: Field) {
  const { label, about, longest, placeholder, value, type, trouble, children } = shown,
    id = useId();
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
      {trouble && <p role="alert">{trouble}</p>}
      <p id={`${id}-about`}>{about}</p>
    </div>
  );
}
function NameField(typed: Typed) {
  const { web } = useWords();
  return <TextField {...typed} label={web.name} about={web.aboutName} longest={LONGEST_NAME} />;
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

// One that is saved by itself, with a button of its own.
type Saved = Typed & { Field: ComponentType<Typed>; isSame: boolean; keep: () => void };
function SavedField({ Field, isSame, keep, ...typed }: Saved) {
  const { web } = useWords();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSame) keep();
      }}
    >
      <Field {...typed}>
        <button className="main" aria-disabled={isSame}>
          {web.save}
        </button>
      </Field>
    </form>
  );
}

// What is typed says why it can't be kept, rather than leave its button dim without a word. A command that the file has
// already can have arguments.
type Refusals = Record<"ofName" | "ofMachine" | "ofCommand", (typed: string) => string>;
function useRefusals(settings: Settings): Refusals {
  const { web } = useWords();
  return {
    ofName: (typed) => (nameIn(typed) === undefined ? web.needsLetter : ""),
    ofMachine: (typed) => (machineIn(typed) ? "" : web.needsName),
    ofCommand: (typed) =>
      commandIn(typed) === undefined && typed !== settings.claudeCommand ? web.noArguments : "",
  };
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
    [name, typeName] = useState(settings.name ?? ""),
    [machine, type] = useState(settings.machine),
    [command, typeCommand] = useState(settings.claudeCommand ?? ""),
    [trouble, tell] = useState<{ of: string | undefined; said: string } | null>(null),
    refusal = useRefusals(settings);
  const called = nameIn(name),
    named = machineIn(machine),
    started = commandIn(command);
  async function change(changes: Partial<Settings>): Promise<void> {
    const { ok, said } = await save(changes);
    tell(ok ? null : { of: Object.keys(changes)[0], said });
  }
  const chosen: Chosen = {
    settings,
    change: (changes) => void change(changes),
    troubleWith: (setting) => (trouble?.of === setting ? trouble.said : ""),
  };
  return (
    <Window name="settings" label={web.settings} close={close}>
      <Title>{web.settings}</Title>
      <h3>{web.thisNotebook}</h3>
      <Whose now={now} />
      <SavedField
        Field={NameField}
        value={name}
        type={typeName}
        trouble={refusal.ofName(name) || chosen.troubleWith("name")}
        isSame={called === undefined || called === settings.name}
        keep={() => {
          typeName(called ?? ""); // as it is written
          void change({ name: called ?? null });
        }}
      />
      <LangChoice {...chosen} />
      <SavedField
        Field={MachineField}
        value={machine}
        type={type}
        trouble={refusal.ofMachine(machine) || chosen.troubleWith("machine")}
        isSame={!named || named === settings.machine}
        keep={() => {
          type(named); // as it is written
          void change({ machine: named });
        }}
      />
      <SavedField
        Field={CommandField}
        value={command}
        type={typeCommand}
        trouble={refusal.ofCommand(command) || chosen.troubleWith("claudeCommand")}
        isSame={started === undefined || started === settings.claudeCommand}
        keep={() => {
          typeCommand(started ?? ""); // as it is written
          void change({ claudeCommand: started ?? null });
        }}
      />
      <FilingChoice {...chosen} />
      <TickingChoice {...chosen} tally={now.tally} />
      <SyncChoice {...chosen} />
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
    [name, typeName] = useState(now.settings.name ?? ""),
    [command, typeCommand] = useState(now.settings.claudeCommand ?? ""),
    called = nameIn(name),
    started = commandIn(command),
    isStuck =
      isSaving || !machineIn(draft.machine) || called === undefined || started === undefined,
    settings = { ...draft, lang },
    refusal = useRefusals(now.settings);
  function change({ lang: other, ...changes }: Partial<Settings>): void {
    if (other) propose(other);
    edit({ ...draft, ...changes });
  }
  const chosen: Chosen = { settings, change, troubleWith: () => "" }; // nothing is written yet
  async function start(): Promise<void> {
    if (isStuck || called === undefined || started === undefined) return;
    wait(true);
    const { ok, said } = await save({ ...settings, name: called, claudeCommand: started });
    if (ok) return close();
    tell(said);
    wait(false);
  }
  return (
    <Window name="settings" label={web.welcome} close={close}>
      <Title>{web.welcome}</Title>
      <p>{web.aboutNotebook}</p>
      <p>{web.notSetUp}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void start();
        }}
      >
        <LangChoice {...chosen} />
        <NameField value={name} type={typeName} trouble={refusal.ofName(name)} />
        <MachineField
          value={draft.machine}
          type={(machine) => change({ machine })}
          trouble={refusal.ofMachine(draft.machine)}
        />
        <CommandField value={command} type={typeCommand} trouble={refusal.ofCommand(command)} />
        <FilingChoice {...chosen} />
        <Whose now={now} />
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
