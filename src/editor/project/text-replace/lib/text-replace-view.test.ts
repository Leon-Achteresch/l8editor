import { expect, it } from "vitest";
import { charRange, displayLineBreaks, flowStatus, groupByComp, hitSnippet, insertedRanges, markSegments, replacementStatus } from "./text-replace-view";

it("marks Unicode scalar ranges and keeps unmarked text intact",()=>{
  expect(markSegments("AA🌿 AA",[{start:4,end:6},{start:0,end:2}],"removed")).toEqual([
    {start:0,text:"AA",kind:"removed"},{start:2,text:"🌿 ",kind:null},{start:4,text:"AA",kind:"removed"},
  ]);
  expect(markSegments("ab",[],"inserted")).toEqual([{start:0,text:"ab",kind:null}]);
});

it("shifts inserted ranges by each earlier replacement, including explicit deletion",()=>{
  expect(insertedRanges([{start:4,end:6},{start:0,end:2}],"$1🌿")).toEqual([{start:0,end:3},{start:5,end:8}]);
  expect(insertedRanges([{start:0,end:2},{start:4,end:6}],"")).toEqual([{start:0,end:0},{start:2,end:2}]);
  const after="X🌿 X"; expect(markSegments(after,insertedRanges([{start:0,end:2},{start:4,end:6}],"X"),"inserted").filter(s=>s.kind).map(s=>s.text)).toEqual(["X","X"]);
});

it("clips hit context by scalar values and shows line breaks visibly",()=>{
  const text=`${"x".repeat(40)}AA\r\ny${"z".repeat(40)}`;
  const snippet=hitSnippet(text,{start:40,end:42},4);
  expect(snippet).toEqual({before:"xxxx",hit:"AA",after:"↵yz",clippedStart:true,clippedEnd:true});
  expect(hitSnippet("🌿AA🌿",{start:1,end:3})).toEqual({before:"🌿",hit:"AA",after:"🌿",clippedStart:false,clippedEnd:false});
});

it("labels ranges one-based and keeps comp order when grouping",()=>{
  expect(charRange({start:0,end:2})).toBe("1–2");expect(charRange({start:4,end:5})).toBe("5");
  expect(groupByComp([{id:10,name:"B"},{id:1,name:"A"},{id:3,name:"C"}],[{comp:1},{comp:10},{comp:1}]).map(g=>[g.comp.id,g.items.length])).toEqual([[10,1],[1,2]]);
});

it("distinguishes unset, explicit empty and invalid replacements and reports flow status",()=>{
  expect(replacementStatus(null,false,256).tone).toBe("muted");
  expect(replacementStatus("",true,256)).toEqual({tone:"warning",text:"Gewählte Treffer werden gelöscht."});
  expect(replacementStatus("x".repeat(300),false,256).tone).toBe("danger");
  expect(flowStatus({task:null,compCount:2,searchTotal:4,selectedCount:1,planChanges:null})).toBe("1 von 4 Treffern gewählt");
  expect(flowStatus({task:null,compCount:2,searchTotal:4,selectedCount:2,planChanges:0})).toBe("Keine Änderung.");
  expect(flowStatus({task:"apply",compCount:2,searchTotal:4,selectedCount:2,planChanges:2})).toContain("angewendet");
  expect(flowStatus({task:null,compCount:0,searchTotal:null,selectedCount:0,planChanges:null})).toBe("Keine Komposition gewählt");
});

it("shows stored paragraph separators as visible line breaks without changing ranges",()=>{
  expect(displayLineBreaks("A\rB\r\nC\nD")).toBe("A\nB\nC\nD");
});
