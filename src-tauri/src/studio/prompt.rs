use super::turn::{Approval, StudioTurn};
use crate::ai::recipes::{BASICS, EDITING, RECIPES, SCENE_3D};

const STUDIO: &str = include_str!("prompt.md");
const PLAN: &str = "Modus „Erst planen“: Du änderst jetzt nichts. Sieh dir das Material an und antworte mit einem kurzen Plan: Idee in einem Satz, Format und Länge, Szenen mit Zeit und Inhalt, Look. Höchstens zwölf Zeilen. Schließe mit der Frage, ob du so loslegen sollst.";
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

#[cfg(test)]
#[path = "prompt_tests.rs"]
mod tests;
