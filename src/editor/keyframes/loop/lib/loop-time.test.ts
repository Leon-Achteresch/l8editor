import { expect,it } from "vitest";
import { formatLoopTime } from "./loop-time";

it.each([[2,"2.000"],[0.00025,"0.00025"],[-0.00025,"-0.00025"],[86400,"86400.000"]] as const)("keeps the displayed time %s useful at the minimum loop period",(time,formatted)=>expect(formatLoopTime(time)).toBe(formatted));
