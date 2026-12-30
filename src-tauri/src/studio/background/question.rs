use crate::ai::provider::{Block, Message};
use crate::studio::fonts::file::Added;
use crate::studio::context::{MARK, Medium, medium, text};
use l8engine_engine::Session;
use l8engine_engine::project::{Comp, ItemId, LayerId};
use serde_json::{Value, json};

const MEDIA_GONE: &str = "Dieses Medium gibt es im Projekt nicht mehr oder es heißt jetzt anders. Such es nach dem Namen oder frag nach.";
const LAYER_GONE: &str = "Diese Ebene gibt es nicht mehr.";
const COMP_GONE: &str = "Diese Komposition gibt es nicht mehr. Ordne die Stelle nach dem Inhalt zu oder frag nach.";
const AFTER_END: &str = "Der Zeitpunkt liegt inzwischen hinter dem Ende der Komposition.";

fn comp_of<'a>(session: &'a Session, mention: &Value) -> Option<&'a Comp> {
    session.project.comp(ItemId(mention["comp"].as_u64()?))
}

fn medium_now(session: &Session, known: &Value) -> Value {
    let item = known["item"].as_u64().and_then(|id| session.project.item(ItemId(id))).filter(|item| known["name"] == item.name.as_str());
    match item {
        Some(item) => json!(medium(item)),
        None => hinted(known, MEDIA_GONE),
    }
}

fn hinted(known: &Value, hint: &str) -> Value {
    let mut known = known.clone();
    known["hint"] = json!(hint);
    known
}

fn note_now(session: &Session, note: &Value) -> Value {
    match comp_of(session, note) {
        None => hinted(note, COMP_GONE),
        Some(comp) if note["from"].as_f64().is_some_and(|from| from > comp.duration.seconds()) => hinted(note, AFTER_END),
        Some(_) => note.clone(),
    }
}

fn layer_now(session: &Session, mention: &Value) -> Value {
    let layer = comp_of(session, mention).and_then(|comp| comp.layer(LayerId(mention["layer"].as_u64()?)));
    let Some(layer) = layer else { return hinted(mention, LAYER_GONE) };
    let mut mention = mention.clone();
    mention["name"] = json!(layer.name);
    mention
}

fn each(context: &Value, key: &str, now: impl Fn(&Value) -> Value) -> Vec<Value> {
    context[key].as_array().into_iter().flatten().map(now).collect()
}

fn read(text: &str) -> Option<Value> {
    serde_json::from_str(text.strip_prefix(MARK)?).ok().filter(Value::is_object)
}

pub fn completed(session: &Session, mut question: Message, (added, fonts): (Vec<Medium>, Vec<Added>)) -> Message {
    let place = question.content.iter().position(|block| matches!(block, Block::Text { text } if read(text).is_some()));
    let known = place.and_then(|place| if let Block::Text { text } = &question.content[place] { read(text) } else { None });
    if known.is_none() && added.is_empty() && fonts.is_empty() {
        return question;
    }
    let mut context = known.unwrap_or_else(|| json!({"media": [], "notes": [], "styles": [], "layers": []}));
    let media = each(&context, "media", |known| medium_now(session, known)).into_iter().chain(added.iter().map(|medium| json!(medium))).collect::<Vec<_>>();
    context["media"] = json!(media);
    context["notes"] = json!(each(&context, "notes", |note| note_now(session, note)));
    context["layers"] = json!(each(&context, "layers", |mention| layer_now(session, mention)));
    if !fonts.is_empty() {
        context["fonts"] = json!(each(&context, "fonts", Value::clone).into_iter().chain(fonts.iter().map(|font| json!(font))).collect::<Vec<_>>());
    }
    let block = Block::Text { text: text(&context) };
    match place {
        Some(place) => question.content[place] = block,
        None => {
            let after = question.content.iter().take_while(|block| matches!(block, Block::ToolResult { .. })).count();
            question.content.insert(after, block);
        }
    }
    question
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::provider::Role;
    use crate::studio::lab::Lab;

    fn asked(content: Vec<Block>) -> Message {
        Message { role: Role::User, content }
    }

    fn done(lab: &Lab, question: Message, added: Vec<Medium>) -> Message {
        lab.engine.with(move |backend| completed(backend.session().unwrap(), question, (added, Vec::new()))).unwrap().recv().unwrap()
    }

    #[test]
    fn mentions_follow_the_project_and_say_what_is_gone() {
        let lab = Lab::new();
        let comp = lab.comp("Film", 320, 180, 2.0);
        let layer = lab.call("layer.newText", json!({"text": "Hallo", "name": "Titel"}))["layer"].as_u64().unwrap();
        let clip = lab.video("Clip", 64, 36, 0.5);
        let context = json!({
            "media": [{"item": clip, "name": "Clip.mp4", "kind": "other"}, {"item": 999, "name": "Weg.mp4"}],
            "notes": [{"id": "a", "comp": comp, "from": 1.0}, {"id": "b", "comp": comp, "from": 9.0}, {"id": "c", "comp": 999, "from": 0.0}],
            "styles": [{"id": "s"}], "skills": [{"name": "licht"}],
            "layers": [{"comp": comp, "layer": layer, "name": "Alt"}, {"comp": comp, "layer": 999, "name": "Weg"}],
        });
        let words = Block::Text { text: "Los".into() };
        let now = done(&lab, asked(vec![Block::Text { text: text(&context) }, words.clone()]), Vec::new());
        let Block::Text { text: block } = &now.content[0] else { panic!() };
        let now_context = read(block).unwrap();
        assert_eq!((&now_context["media"][0]["kind"], &now_context["media"][1]["hint"]), (&json!("video"), &json!(MEDIA_GONE)));
        let hints: Vec<&Value> = now_context["notes"].as_array().unwrap().iter().map(|note| &note["hint"]).collect();
        assert_eq!(hints, [&Value::Null, &json!(AFTER_END), &json!(COMP_GONE)]);
        assert_ne!(now_context["layers"][0]["name"], "Alt");
        assert_eq!(now_context["layers"][1]["hint"], LAYER_GONE);
        assert_eq!((&now_context["styles"], &now_context["skills"], &now.content[1]), (&context["styles"], &context["skills"], &words));
    }

    #[test]
    fn new_fonts_join_those_the_question_already_names() {
        let lab = Lab::new();
        let old = json!({"family": "Inter", "weights": [400], "italic": false});
        let context = json!({"media": [], "notes": [], "styles": [], "layers": [], "fonts": [old]});
        let question = asked(vec![Block::Text { text: text(&context) }]);
        let added = Added { family: "Fraunces".into(), weights: vec![700], italic: true };
        let now = lab.engine.with(move |backend| completed(backend.session().unwrap(), question, (Vec::new(), vec![added]))).unwrap().recv().unwrap();
        let Block::Text { text: block } = &now.content[0] else { panic!() };
        assert_eq!(read(block).unwrap()["fonts"], json!([old, {"family": "Fraunces", "weights": [700], "italic": true}]));
    }

    #[test]
    fn new_files_get_a_context_behind_the_open_results() {
        let lab = Lab::new();
        let clip = lab.video("Clip", 64, 36, 0.5);
        let added = lab.engine.with(move |backend| vec![medium(backend.session().unwrap().project.item(ItemId(clip)).unwrap())]).unwrap().recv().unwrap();
        let result = Block::ToolResult { tool_use_id: "a".into(), content: "Ja".into(), is_error: false, image: None };
        let question = asked(vec![result.clone(), Block::Text { text: "Los".into() }]);
        assert_eq!(done(&lab, question.clone(), Vec::new()), question);
        let now = done(&lab, question, added);
        assert_eq!((now.content.len(), &now.content[0]), (3, &result));
        assert!(matches!(&now.content[1], Block::Text { text } if text.starts_with(MARK) && text.contains("Clip.mp4")));
    }
}
