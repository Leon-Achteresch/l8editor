import { expect,it } from "vitest";
import { sourceContext } from "../test-data/source-context";
import { sourceColorContextSchema,colorContextGroups } from "./color-context";

it("distinguishes absent declared profile from the renderer's managed sRGB assumption",()=>{
 const data=sourceColorContextSchema.parse(sourceContext);const rows=colorContextGroups(data).flatMap(group=>group.rows);
 expect(rows.find(row=>row.label==="Quellprofil")?.value).toBe("Nicht hinterlegt");
 expect(rows.find(row=>row.label==="Zum Arbeitsraum")?.value).toContain("sRGB-Annahme");
});
it("makes Preserve RGB, unconfigured working space and non-file sources explicit",()=>{
 const preserved={...sourceContext,source:{...sourceContext.source,preserveRgb:true,inputProfile:null}};
 expect(colorContextGroups(preserved)[0].rows.find(row=>row.label==="Zum Arbeitsraum")?.value).toBe("RGB-Werte ohne Profilumrechnung");
 const unmanaged={...sourceContext,project:{...sourceContext.project,workingSpace:null,workingGamma:2.4 as const}};
 expect(colorContextGroups(unmanaged)[1].rows).toContainEqual({label:"Arbeitsraum",value:"Keiner (unverwaltet)"});
 const generated={...sourceContext,source:{...sourceContext.source,scope:"notApplicable" as const,linearLight:null,preserveRgb:null,inputProfile:null}};
 expect(colorContextGroups(generated)[0].rows).toEqual([{label:"Quellprofil",value:"Kein einzelnes Dateiprofil"}]);
});
it("keeps active proxy/original and unrecognized profiles/display settings distinct",()=>{
 const data={...sourceContext,source:{...sourceContext.source,scope:"proxy" as const,profile:{id:"future",label:"Unknown Wide"},originalProfile:{id:"rec709",label:"HDTV"}},viewer:{...sourceContext.viewer,displayRecognized:false,displayConfigured:"unknown-monitor"}};
 const groups=colorContextGroups(data);
 expect(groups[0].title).toBe("Quelle · Proxy in Verwendung");expect(groups[0].rows[0].value).toContain("Unbekanntes Profil");expect(groups[0].rows).toContainEqual({label:"Originalprofil",value:"HDTV"});
 expect(groups[2].rows.find(row=>row.label==="Anzeigeprofil")?.value).toContain("nicht erkannt");
});
it("rejects incomplete, malformed and unsupported gamma values instead of filling defaults",()=>{
 for(const value of [{},{...sourceContext,viewer:{}},{...sourceContext,source:{...sourceContext.source,profile:undefined}},{...sourceContext,project:{...sourceContext.project,workingGamma:1.7}}])expect(sourceColorContextSchema.safeParse(value).success).toBe(false);
});

it("never invents an input transform when a nullable interpretation value is unknown",()=>{
 const data={...sourceContext,source:{...sourceContext.source,preserveRgb:null,inputProfile:null}};
 expect(colorContextGroups(data)[0].rows.find(row=>row.label==="Zum Arbeitsraum")?.value).toBe("Umrechnung unbekannt");
 const missingInput={...data,source:{...data.source,preserveRgb:false}};
 expect(colorContextGroups(missingInput)[0].rows.find(row=>row.label==="Zum Arbeitsraum")?.value).toBe("Eingangsprofil unbekannt");
});
