import { expect, it, vi } from "vitest";
import { loadProjectFolderOutputs, parseProjectFolderOutputs } from "./project-folder-outputs";
import { engineCall } from "../../lib/engine";

vi.mock("../../lib/engine",()=>({engineCall:vi.fn()}));

const request = { root:"/delivery", items:[4] };
const item = {item:4,comp:1,compName:"Title",relativeFolder:"Titles/English",before:"/old/Title_[####].png",template:"[compName]_[####].png",path:"/delivery/Titles/English/Title_[####].png",outputs:["/delivery/Titles/English/Title_[####].png"]};
const result = {revision:7,prefsRevision:1,root:"/delivery",requestedRoot:"/delivery",items:[item]};

it("validates native primary suggestions and frame patterns without changing the request or data",()=>{
  const before=JSON.stringify(result);
  expect(parseProjectFolderOutputs(result,request)).toEqual(result);
  expect(JSON.stringify(result)).toBe(before);
  expect(request).toEqual({root:"/delivery",items:[4]});
});

it.each([null,{}, {...result,revision:-1},{...result,items:[]},{...result,items:[{...item,outputs:[]}]}])("rejects incomplete responses %#",raw=>{
  expect(()=>parseProjectFolderOutputs(raw,request)).toThrow();
});

it.each([
  {...result,requestedRoot:"/previous"}, {...result,items:[{...item,item:5}]}, {...result,items:[item,item]},
  {...result,root:"relative"}, {...result,items:[{...item,relativeFolder:"../escape"}]},
  {...result,items:[{...item,relativeFolder:"/absolute"}]}, {...result,items:[{...item,relativeFolder:"a\\b"}]},
  {...result,items:[{...item,path:"/delivery-other/file.mp4"}]}, {...result,items:[{...item,path:"/delivery/../escape.mp4"}]},
  {...result,items:[{...item,outputs:["/elsewhere/frame.png"]}]},
  {...result,items:[{...item,outputs:["/delivery/frame\u0000.png"]}]},
])("rejects stale, duplicate and escaping responses %#",raw=>expect(()=>parseProjectFolderOutputs(raw,request)).toThrow());

it("accepts explicit Windows roots and project-root compositions",()=>{
  const raw={...result,root:"D:\\Delivery",requestedRoot:"D:\\Delivery",items:[{...item,relativeFolder:"",path:"D:\\Delivery\\Title.mp4",outputs:["D:\\Delivery\\Title.mp4"]}]};
  expect(parseProjectFolderOutputs(raw,{root:"D:\\Delivery",items:[4]})).toEqual(raw);
});

it.each(["D:\\","\\\\server\\share\\","\\\\server\\share\\Delivery"])("accepts a drive or network share %s and keeps outputs below it",root=>{
  const path=`${root.replace(/\\$/,"")}\\Titles\\Title.mp4`;
  const raw={...result,root,requestedRoot:root,items:[{...item,relativeFolder:"Titles",path,outputs:[path]}]};
  expect(parseProjectFolderOutputs(raw,{root,items:[4]})).toEqual(raw);
  for(const outside of ["E:\\Title.mp4","\\\\server\\other\\Title.mp4",`${root}\\..\\Title.mp4`]){
    expect(()=>parseProjectFolderOutputs({...raw,items:[{...raw.items[0],path:outside}]},{root,items:[4]})).toThrow();
  }
});

it.each(["Ungültiger Projektordner.",null])("shows rejected IPC strings and unknown failures as readable errors %#",async failure=>{
  vi.mocked(engineCall).mockRejectedValueOnce(failure);
  await expect(loadProjectFolderOutputs(request)).rejects.toThrow(typeof failure === "string" ? failure : "konnte nicht geladen");
});
