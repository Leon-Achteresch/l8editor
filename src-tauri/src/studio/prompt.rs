use super::turn::{Approval, StudioTurn};
use crate::ai::recipes::{BASICS, EDITING, RECIPES, SCENE_3D};

const STUDIO: &str = include_str!("prompt.md");
const CHILD: &str = include_str!("crew/child.md");
const CHILD_CRAFT: [&str; 4] = ["Bild und Schrift:", "Code-Szenen (code_scene)", "Bewegung:", "Raum verstehen:"];
const PLAN: &str = "Modus „Erst planen“: Der Nutzer will zuerst nur einen Plan. Die Werkzeuge zum Bauen, Ändern und Exportieren sind deshalb absichtlich ausgeschaltet. Das ist kein Fehler: Sag nie, dass Funktionen fehlen, und rate nie zum Neustart. Sagt der Nutzer ja, sind sie in der nächsten Nachricht wieder da. Liegt Material vor, sieh es dir mit look an und lies Sprache mit transcript. Antworte mit einem Satz zu Idee, Format und Länge und danach einer kurzen nummerierten Liste, je Szene eine Zeile: Zeit, Bild, Text. Höchstens zwölf Zeilen, nie eine Tabelle. Will der Nutzer Fragen oder fehlt etwas Entscheidendes, frag mit ask_user. Schließe mit dem Angebot, es so zu bauen.";
const AUTO: &str = "Modus „Selbstständig“: Schreiben im Projektordner ist freigegeben. Arbeite ohne Zwischenfragen bis zum fertigen Video.";
const ASK: &str = "Modus „Nachfragen“: Vor dem Schreiben von Dateien fragt die App den Nutzer. Er hat dafür neun Minuten.";

pub fn text(turn: &StudioTurn) -> String {
    let mode = match (turn.plan, turn.approval) {
        (true, _) => PLAN,
        (false, Approval::Auto) => AUTO,
        (false, Approval::Ask) => ASK,
    };
    [STUDIO.trim_end(), BASICS, RECIPES, EDITING, SCENE_3D, mode].join("\n\n")
}

pub fn for_child() -> String {
    let studio = STUDIO.replace("\r\n", "\n");
    let craft = studio.trim_end().split("\n\n").filter(|part| CHILD_CRAFT.iter().any(|head| part.starts_with(head)));
    std::iter::once(CHILD.trim_end()).chain(craft).collect::<Vec<_>>().join("\n\n")
}

#[cfg(test)]
#[path = "prompt_tests.rs"]
mod tests;
