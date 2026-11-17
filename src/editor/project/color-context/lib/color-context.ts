import { z } from "zod";
import type { SourceColorContextData, ColorContextGroup } from "../types/color-context";

const id = z.number().int().nonnegative();
const profile = z.object({ id:z.string().min(1).max(256), label:z.string().min(1).max(512) });
export const sourceColorContextSchema = z.object({
  revision:id, prefsRevision:id,
  item:z.object({id,name:z.string(),type:z.string()}),
  source:z.object({scope:z.enum(["original","proxy","notApplicable"]),profile:profile.nullable(),originalProfile:profile.nullable(),inputProfile:profile.nullable(),linearLight:z.boolean().nullable(),preserveRgb:z.boolean().nullable(),proxyPresent:z.boolean()}),
  project:z.object({engine:z.enum(["adobe","ocio"]),workingSpace:profile.nullable(),workingLinear:z.boolean(),blendLinear:z.boolean(),outputSpace:profile,workingGamma:z.union([z.literal(2.2),z.literal(2.4)]).nullable()}),
  viewer:z.object({displayColorManagement:z.boolean(),displayConfigured:z.string().max(512),displayRecognized:z.boolean(),displayResolved:profile,simulation:z.string().min(1).max(512),simulationPreserveRgb:z.boolean()}),
});
const PROFILE_IDS = new Set(["srgb","rec709","rec2020","p3","acescg","aces2065","rec2100pq","rec2100hlg"]);
function profileLabel(value: SourceColorContextData["source"]["profile"]):string {
  if (!value) return "Nicht hinterlegt";
  return PROFILE_IDS.has(value.id) ? value.label : `Unbekanntes Profil: ${value.label} (${value.id})`;
}
export function colorContextGroups(data:SourceColorContextData):ColorContextGroup[] {
  const {source,project,viewer}=data;
  const file=source.scope!=="notApplicable";
  const input=source.preserveRgb===null ? "Umrechnung unbekannt" : source.preserveRgb ? "RGB-Werte ohne Profilumrechnung" : !project.workingSpace ? "Keine Profilumrechnung (unverwaltet)" : !source.inputProfile ? "Eingangsprofil unbekannt" : `${profileLabel(source.inputProfile)} → ${profileLabel(project.workingSpace)}${!source.profile && source.inputProfile?.id === "srgb" ? " · sRGB-Annahme" : ""}`;
  const sourceRows=[{label:source.scope==="proxy"?"Proxyprofil":"Quellprofil",value:file?profileLabel(source.profile):"Kein einzelnes Dateiprofil"}];
  if(file){sourceRows.push({label:"Zum Arbeitsraum",value:input},{label:"Linear Light",value:source.linearLight===null?"Unbekannt":source.linearLight?"Ein":"Aus"});}
  if(source.scope==="proxy")sourceRows.push({label:"Originalprofil",value:data.item.type==="Composition"?"Kein einzelnes Dateiprofil":profileLabel(source.originalProfile)});
  const projectRows=[
    {label:"Arbeitsraum",value:project.workingSpace?`${profileLabel(project.workingSpace)}${project.workingLinear?" · linear":""}`:"Keiner (unverwaltet)"},
    {label:"Farbengine",value:project.engine==="ocio"?"OCIO (integriert)":"Intern (ICC-Stil)"},
    {label:"Ausgabeprofil (gesetzt)",value:profileLabel(project.outputSpace)},
    {label:"Mischung",value:project.workingLinear||project.blendLinear?"Linear":"Nicht linear"},
  ];
  if(project.workingGamma!==null)projectRows.push({label:"Arbeitsgamma",value:project.workingGamma===2.4?"2,4 (Potenzkurve)":"2,2 (sRGB-Kurve)"});
  return [{title:source.scope==="proxy"?"Quelle · Proxy in Verwendung":"Quelle",rows:sourceRows},{title:"Projekt",rows:projectRows},{title:"Viewer-Konfiguration",description:"Zusätzliche Viewer-Profilumrechnung und Simulation werden hier nicht angewendet.",rows:[
    {label:"Farbmanagement",value:viewer.displayColorManagement?"Ein":"Aus"},
    {label:"Anzeigeprofil",value:viewer.displayRecognized?profileLabel(viewer.displayResolved):`${profileLabel(viewer.displayResolved)} (Annahme; „${viewer.displayConfigured||"kein Eintrag"}“ nicht erkannt)`},
    {label:"Simulation",value:`${viewer.simulation}${viewer.simulationPreserveRgb?" · RGB erhalten":""}`},
  ]}];
}
