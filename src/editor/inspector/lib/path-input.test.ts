import { expect, it } from "vitest";
import { pathPreview } from "./path-input";

it("previews imported paths with many points without overflowing the argument stack",()=>{
  const vertices:[number,number][]=Array.from({length:150_000},(_,index)=>[index,Math.sin(index)]);
  const preview=pathPreview({vertices,in_tangents:[],out_tangents:[],closed:false});
  expect(preview).not.toBeNull();
  expect(preview?.viewBox).not.toMatch(/NaN|Infinity/);
  expect(preview?.d.startsWith("M ")).toBe(true);
});

it("keeps extreme finite coordinates from producing invalid SVG bounds",()=>{
  for(const extreme of [1e308,8e307])expect(pathPreview({vertices:[[-extreme,0],[extreme,0]],in_tangents:[],out_tangents:[],closed:false})).toBeNull();
});
