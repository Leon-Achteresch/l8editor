import { type MotionValue } from "motion/react";

import type { PullToRefreshStatus } from "./pull-to-refresh";
export type RefreshBuddyProps = {
  progress: MotionValue<number>;
  status: PullToRefreshStatus;
  reduce: boolean;
};
