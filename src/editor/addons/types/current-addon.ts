import type { Snapshot } from "../../types/editor";
import type { AddonTarget } from "./addon-catalog";
import type { AddonSourceProps } from "./addons";

export type SnapshotComp = NonNullable<Snapshot["comp"]>;

export interface CurrentAddon {
  addon: AddonSourceProps["addon"];
  target: AddonTarget;
}
