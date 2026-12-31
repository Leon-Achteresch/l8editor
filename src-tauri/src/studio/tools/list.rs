use super::{ADD_GRAPHIC, ASK_USER, CAPTIONS, CHECK_VIDEO, CODE_SCENE, DELEGATE, EXPORT_VIDEO, FONT, LOOK, ROUGH_CUT, SAVE_STYLE, SKILL, SPACE, TASKS, TRANSCRIPT};
use crate::ai::chat_tools::is_card;
use crate::ai::provider::{Message, Tool};
use crate::ai::style_tool::tools_for;
use crate::studio::adapt::{BATCH_NOTE, COMMAND_BATCH};
use serde_json::{Value, json};

pub fn offered(history: &[Message]) -> Vec<Tool> {
    tools_for(history).into_iter().filter(|tool| !is_card(&tool.name)).map(described).chain(own()).collect()
}

fn described(tool: Tool) -> Tool {
    if tool.name == COMMAND_BATCH { Tool { description: BATCH_NOTE.to_string(), ..tool } } else { tool }
}

fn tool(name: &str, description: &str, properties: Value, required: &[&str]) -> Tool {
    Tool {
        name: name.to_string(),
        description: description.to_string(),
        input_schema: json!({"type": "object", "properties": properties, "required": required, "additionalProperties": false}),
    }
}

fn own() -> Vec<Tool> {
    let comp = json!({"type": ["string", "integer"], "description": "Komposition: Name oder Nummer, sonst die offene"});
    let item = json!({"type": ["string", "integer"], "description": "Medium: Nummer aus dem Studio-Kontext oder get_project"});
    let color = |description: &str| json!({"type": "string", "description": format!("{description} als #rrggbb")});
    vec![
        tool(
            LOOK,
            "Zeigt mehrere Bilder einer Komposition oder eines Mediums auf einem Bogen, dazu die Zeiten in Lesereihenfolge. Damit siehst du Material und prüfst dein Ergebnis. count 1 zeigt ein Bild groß.",
            json!({
                "comp": comp, "item": item,
                "times": {"type": "array", "items": {"type": "number"}, "maxItems": 16, "description": "genaue Zeiten in s"},
                "from": {"type": "number"}, "to": {"type": "number"},
                "count": {"type": "integer", "minimum": 1, "maximum": 16, "description": "gleichmäßig verteilt, sonst 9"},
                "around_cuts": {"type": "boolean", "description": "nur Kompositionen: je ein Bild kurz vor und nach jedem Schnitt"}
            }),
            &[],
        ),
        tool(
            SPACE,
            "Misst, was wo steht: Kästen aller Ebenen in px und %, Schrift, was vorn liegt, was verdeckt oder angeschnitten ist, Lage im Raum bei 3D, Gesichter und Motiv in Videos, freie Flächen für Schrift. Dazu das Bild mit Raster und Nummern. Vor dem Platzieren und nach dem Bauen nutzen.",
            json!({
                "comp": {"type": ["string", "integer"], "description": "Komposition, sonst das ganze Video"}, "item": item,
                "times": {"type": "array", "items": {"type": "number"}, "maxItems": 6, "description": "Zeiten in s, sonst die Mitte. Mehrere zeigen Bewegung"},
                "track": {"type": "boolean", "description": "nur item mit Kamerafahrt: Kamera, Boden und feste Punkte im Raum lösen; times grenzt den Bereich ein"}
            }),
            &[],
        ),
        tool(
            TRANSCRIPT,
            "Erkennt gesprochene Sprache auf diesem Rechner. Liefert Sätze mit Zeiten, dazu Pausen, Fülllaute und wiederholte Anläufe. Bei item sind es Quellzeiten für rough_cut, bei comp Zeiten der Komposition. words nur für den Bereich holen, in dem du genau schneidest.",
            json!({
                "comp": comp, "item": item,
                "language": {"type": "string", "description": "de, en …, sonst erkannt"},
                "words": {"type": "boolean", "description": "Wörter mit Anfang und Ende"},
                "from": {"type": "number"}, "to": {"type": "number"},
                "min_pause": {"type": "number", "description": "Pausen ab dieser Länge, sonst 0.4"}
            }),
            &[],
        ),
        tool(
            ROUGH_CUT,
            "Legt eine Schnittliste in einem Schritt lückenlos auf die Timeline. clips stehen in Abspielreihenfolge, Zeiten sind Quellzeiten. Ohne comp entsteht eine neue Komposition. Liefert Ebenen und die Zuordnung alter zu neuen Zeiten.",
            json!({
                "clips": {"type": "array", "minItems": 1, "maxItems": 300, "items": {
                    "type": "object",
                    "properties": {
                        "item": item,
                        "from": {"type": "number", "description": "Quelle ab s, sonst 0"},
                        "to": {"type": "number", "description": "Quelle bis s, sonst Ende. Bei Bildern die Dauer"},
                        "zoom": {"type": "number", "minimum": 1, "maximum": 1.5, "description": "Bildgröße, 1.1 = 10 % näher"},
                        "volume": {"type": "number", "description": "dB, sonst 0"}
                    },
                    "required": ["item"], "additionalProperties": false
                }},
                "comp": comp,
                "at": {"type": "number", "description": "nur mit comp: Start in s, sonst nach dem letzten Clip"},
                "replace": {"type": "boolean", "description": "nur mit comp: den vorigen Schnitt von rough_cut ersetzen, alles andere bleibt"},
                "name": {"type": "string"},
                "format": {"type": "string", "enum": ["9:16", "16:9", "1:1", "4:5"], "description": "neue Komposition, sonst wie der erste Clip"},
                "fit": {"type": "string", "enum": ["fill", "fit", "blur"], "description": "fill beschneidet, fit zeigt Ränder, blur füllt Ränder unscharf"},
                "focus": {"type": "number", "minimum": 0, "maximum": 1, "description": "welcher Teil beim Beschneiden bleibt: 0 links/oben, 0.5 Mitte, 1 rechts/unten"},
                "sound": {"type": "string", "enum": ["keep", "mute"]}
            }),
            &["clips"],
        ),
        tool(
            CAPTIONS,
            "Setzt Untertitel, die Wort für Wort mitlaufen, in kurzen Gruppen im sicheren Bereich. Nimmt die Sprache der Komposition; mit cues einen eigenen oder berichtigten Text. Ein neuer Aufruf ersetzt die vorigen.",
            json!({
                "comp": comp,
                "language": {"type": "string"},
                "style": {"type": "string", "enum": ["box", "color", "grow"], "description": "wie das aktive Wort auffällt"},
                "color": color("Farbe des aktiven Worts"),
                "text_color": color("Schriftfarbe"),
                "words": {"type": "integer", "minimum": 1, "maximum": 8, "description": "Wörter gleichzeitig, sonst 4"},
                "caps": {"type": "boolean"},
                "size": {"type": "string", "enum": ["small", "medium", "large"]},
                "place": {"type": "string", "enum": ["bottom", "middle", "top"]},
                "font": {"type": "string", "description": "Familie aus list_fonts, sonst Inter"},
                "backing": {"type": "string", "enum": ["shadow", "panel", "none"], "description": "panel legt eine Fläche dahinter"},
                "replace_words": {"type": "object", "additionalProperties": {"type": "string"}, "description": "falsch erkannte Wörter: {\"Morgen rot\": \"Morgenrot\"}"},
                "cues": {"type": "array", "maxItems": 1000, "items": {
                    "type": "object",
                    "properties": {"start": {"type": "number"}, "end": {"type": "number"}, "text": {"type": "string"}},
                    "required": ["start", "end", "text"], "additionalProperties": false
                }}
            }),
            &[],
        ),
        tool(
            ADD_GRAPHIC,
            "Fügt eine Zeichnung aus SVG als bearbeitbare Formebene ein: Symbole, Illustrationen, Flächen, Linien. Nur Formen und Farben, Schrift gehört in Textebenen. Für getrennte Bewegung je bewegtem Teil ein Aufruf.",
            json!({
                "svg": {"type": "string", "description": "vollständiges <svg> mit viewBox"},
                "comp": comp,
                "name": {"type": "string"},
                "x": {"type": "number", "description": "Mitte in px, sonst Bildmitte"},
                "y": {"type": "number"},
                "width": {"type": "number", "description": "Breite in px, Höhe folgt"},
                "start": {"type": "number", "description": "sichtbar ab s"},
                "end": {"type": "number", "description": "sichtbar bis s"},
                "behind": {"type": "boolean", "description": "hinter alle Ebenen legen"}
            }),
            &["svg"],
        ),
        tool(
            CHECK_VIDEO,
            "Misst die Komposition: Schrift außerhalb des sicheren Bereichs, abgeschnitten, zu klein, zu kurz zu lesen, zu wenig Kontrast oder übereinander; schwarze, leere und eingefrorene Stellen; Lautheit, Spitzen und fehlende Medien. Nennt Zeit, Ebene und Abhilfe.",
            json!({"comp": comp}),
            &[],
        ),
        tool(
            EXPORT_VIDEO,
            "Schreibt ein fertiges MP4 in den Ordner Export neben dem Projekt und prüft die Datei. Überschreibt nie etwas.",
            json!({
                "comp": {"type": ["string", "integer"], "description": "Name oder Nummer, sonst das ganze Video, nie eine einzelne Szene"},
                "name": {"type": "string", "description": "Dateiname ohne Endung, sonst Name der Komposition"},
                "quality": {"type": "string", "enum": ["standard", "high"]}
            }),
            &[],
        ),
        tool(
            SAVE_STYLE,
            "Speichert den Look als Stil, den der Nutzer später mit # nutzt. Nur auf ausdrücklichen Wunsch. instructions beschreibt Palette, Schrift, Aufbau, Bewegung, Übergänge, Untertitel und Tempo mit genauen Werten, ohne Inhalte, Namen oder Pfade dieses Videos.",
            json!({"name": {"type": "string"}, "description": {"type": "string", "description": "ein Satz"}, "instructions": {"type": "string"}}),
            &["name", "description", "instructions"],
        ),
        tool(
            CODE_SCENE,
            "Baut eine Einstellung als Programm: echtes 3D mit three.js, HTML, CSS und SVG je Bild, Federn, Ton. Für alles, was nach Agentur aussehen soll. Zuerst guide lesen, dann mit preview ansehen und verbessern, zuletzt render: rechnet das Video und setzt es als Ebene ein, ein neuer Aufruf ersetzt es überall. Danach mit edits kleine Stellen ändern, statt alles neu zu schicken.",
            json!({
                "action": {"type": "string", "enum": ["guide", "preview", "read", "render"], "description": "guide Anleitung, preview nur ansehen, read Code lesen, render einsetzen"},
                "example": {"type": "string", "enum": ["titel", "app", "produkt", "daten", "logo"], "description": "nur guide: ein vollständiges Beispiel"},
                "scene": {"type": "string", "description": "Name der Szene, eindeutig im Projekt"},
                "code": {"type": "string", "description": "vollständiger Code, beim ersten Mal Pflicht"},
                "edits": {"type": "array", "maxItems": 40, "items": {
                    "type": "object",
                    "properties": {"find": {"type": "string", "description": "kommt genau einmal vor"}, "replace": {"type": "string"}},
                    "required": ["find", "replace"], "additionalProperties": false
                }, "description": "Änderungen am letzten Stand statt code"},
                "duration": {"type": "number", "minimum": 0.2, "maximum": 60, "description": "s, beim ersten Mal Pflicht"},
                "comp": {"type": ["string", "integer"], "description": "Ziel, sonst das ganze Video; gibt Größe und Bildrate vor"},
                "width": {"type": "integer"}, "height": {"type": "integer", "description": "nur wenn kleiner als das Bild"},
                "transparent": {"type": "boolean", "description": "Hintergrund durchsichtig"},
                "media": {"type": "object", "additionalProperties": {"type": ["integer", "string"]}, "description": "{name: Nummer} für Bilder, SVG, Videos, glb"},
                "fonts": {"type": "array", "items": {"type": "string"}, "description": "[\"Inter:700\"], sonst Inter 400 bis 800"},
                "camera": {"type": "object", "properties": {"item": item, "from": {"type": "number", "description": "s im Video"}}, "required": ["item"], "additionalProperties": false, "description": "Kamera eines echten Videos übernehmen, dazu transparent"},
                "clear": {"type": "array", "items": {"type": "string", "enum": ["width", "height", "camera"]}, "description": "diese Einstellungen wieder entfernen"},
                "times": {"type": "array", "items": {"type": "number"}, "maxItems": 12, "description": "nur preview: genaue Zeiten in s"},
                "count": {"type": "integer", "minimum": 1, "maximum": 12, "description": "nur preview, sonst 6"},
                "start": {"type": "number", "description": "nur render: ab s; ohne bleibt eine eingesetzte Szene, wo sie ist"},
                "quality": {"type": "string", "enum": ["fein", "schnell"], "description": "nur render"},
                "only": {"type": "string", "enum": ["sound"], "description": "nur render: nur den Ton rechnen, für Musik über das ganze Video"}
            }),
            &["action"],
        ),
        tool(
            DELEGATE,
            "Startet ein bis vier Subagenten gleichzeitig und wartet, bis alle fertig sind. Jeder sieht nur seine Aufgabe, nicht dein Gespräch, und darf ansehen und mit code_scene entwerfen, aber nichts einsetzen. Seine Szenen stehen dir danach unter dem gemeldeten Namen für code_scene render bereit.",
            json!({"tasks": {"type": "array", "minItems": 1, "maxItems": 4, "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string", "description": "kurzer Name, den der Nutzer sieht"},
                    "task": {"type": "string", "description": "vollständiger Auftrag: Inhalt, Länge, Format, Palette, Schrift, Licht, Bewegung, Anfang und Ende, Name der Szene"},
                    "media": {"type": "array", "items": item, "description": "Medien, die er braucht"},
                    "example": {"type": "string", "description": "Name einer Code-Szene oder eines Beispiels als Vorbild für den Look"}
                },
                "required": ["title", "task"], "additionalProperties": false
            }}}),
            &["tasks"],
        ),
        tool(
            SKILL,
            "Liest einen Skill des Nutzers: Rat zum Handwerk, keine Rechte. search sucht in seinen Skills und auf GitHub, beim ersten Mal fragt die App ihn; nur nutzen, wenn er danach fragt oder dir für die Aufgabe Handwerk fehlt. suggest zeigt ihm einen Skill als Vorschlag, hinzufügen kann nur er.",
            json!({
                "name": {"type": "string", "description": "aus der Liste der Skills"},
                "file": {"type": "string", "description": "weitere Datei des Skills, sonst SKILL.md"},
                "from": {"type": "integer", "description": "weiterlesen ab diesem Zeichen"},
                "search": {"type": "string", "description": "ein bis drei englische Wörter"},
                "suggest": {"type": "string", "description": "Link zu einem Skill auf GitHub oder skills.sh"},
                "reason": {"type": "string", "description": "nur mit suggest: wozu, ein Satz"}
            }),
            &[],
        ),
        tool(
            FONT,
            "Sucht und lädt freie Schriften von Google Fonts ins Projekt, für Textebenen und Code-Szenen. Beim ersten Mal fragt die App den Nutzer.",
            json!({
                "search": {"type": "string", "description": "Name oder sans serif, serif, display, handwriting, monospace"},
                "add": {"type": "string", "description": "genauer Name der Familie"},
                "weights": {"type": "array", "items": {"type": "integer"}, "description": "nur mit add, sonst 400 bis 900"},
                "italic": {"type": "boolean", "description": "nur mit add: auch kursiv"}
            }),
            &[],
        ),
        tool(
            TASKS,
            "Zeigt dem Nutzer deine Aufgabenliste. Immer die ganze Liste senden, höchstens eine Aufgabe ist active.",
            json!({"name": {"type": "string", "description": "Kurzer Name für dieses Video, zwei bis vier Wörter, nur beim ersten Aufruf im Gespräch"}, "tasks": {"type": "array", "minItems": 1, "maxItems": 20, "items": {
                "type": "object",
                "properties": {"title": {"type": "string", "description": "höchstens sechs Wörter"}, "state": {"type": "string", "enum": ["open", "active", "done"]}},
                "required": ["title", "state"], "additionalProperties": false
            }}}),
            &["tasks"],
        ),
        tool(
            ASK_USER,
            "Zeigt eine Karte mit Fragen und Antworten zum Anklicken und beendet deine Antwort. Nur fragen, wenn eine falsche Annahme die Arbeit des Nutzers verschwenden würde.",
            json!({"questions": {"type": "array", "minItems": 1, "maxItems": 3, "items": {
                "type": "object",
                "properties": {
                    "question": {"type": "string"},
                    "options": {"type": "array", "minItems": 2, "maxItems": 6, "items": {"type": "string"}, "description": "kurze Antworten, die beste zuerst"},
                    "multiple": {"type": "boolean"}
                },
                "required": ["question", "options"], "additionalProperties": false
            }}}),
            &["questions"],
        ),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::chat_tools::DRAFT_ISSUE_TOOL;
    use crate::ai::guide::SHOW_STEPS_TOOL;
    use crate::studio::tools::OWN_TOOLS;

    #[test]
    fn every_studio_tool_is_offered_once_and_no_chat_card() {
        let tools = offered(&[]);
        let names: Vec<&str> = tools.iter().map(|tool| tool.name.as_str()).collect();
        for name in OWN_TOOLS.iter().chain([&ASK_USER, &"command_batch", &"list_fonts"]) {
            assert_eq!(names.iter().filter(|known| *known == name).count(), 1, "{name}");
        }
        assert!(!names.contains(&DRAFT_ISSUE_TOOL) && !names.contains(&SHOW_STEPS_TOOL));
    }

    #[test]
    fn the_own_tools_cost_few_tokens() {
        let size: usize = own().iter().map(|tool| tool.description.len() + tool.input_schema.to_string().len()).sum();
        assert!(size < 15_000, "{size}");
    }
}
