import { Fragment } from "react";
import { shortcutKeys } from "../lib/shortcut-keys";
import type { CommandKeysProps } from "../types/command-palette-parts";

export function CommandKeys({ hint }: CommandKeysProps) {
  return <span className="command-palette-keys">
    <span className="sr-only">{`Tastenkürzel ${hint}`}</span>
    {shortcutKeys(hint).map((keys, alternative) => <Fragment key={keys.join("+")}>
      {alternative > 0 && <span aria-hidden="true">/</span>}
      {keys.map((key, index) => <kbd key={`${key}-${index}`} aria-hidden="true">{key}</kbd>)}
    </Fragment>)}
  </span>;
}
