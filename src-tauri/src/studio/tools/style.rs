use super::input::text;
use crate::ai::agent::ToolOutput;
use crate::studio::host::{StudioHost, read};
use crate::studio::styles;
use crate::studio::types::Style;
use crate::studio::versions::picture;
use l8engine_automation::base64;
use serde_json::{Value, json};

const PATHS: [&str; 5] = ["://", ":\\", ":/", "/Users/", "/home/"];
const NO_PATHS: &str = "Ein Stil enthält keine Pfade oder Adressen. Beschreibe nur den Look.";

pub async fn run(host: &StudioHost<'_>, input: &Value) -> Result<ToolOutput, String> {
    let field = |key: &str| text(input, key).map(str::to_string).ok_or_else(|| format!("{key} fehlt."));
    let style = Style { name: field("name")?, description: field("description")?, instructions: field("instructions")?, ..Style::default() };
    if PATHS.iter().any(|part| style.instructions.contains(part)) {
        return Err(NO_PATHS.into());
    }
    host.ask_first(super::SAVE_STYLE, input).await?;
    let image = read(host.engine(), |session| Ok(picture(session))).await?;
    let style = Style { image: image.map(|bytes| format!("data:image/jpeg;base64,{}", base64::encode(&bytes))), ..style };
    let _turn = host.studio.turn();
    let saved = styles::save(&host.root, style)?;
    Ok(json!({"id": saved.id, "name": saved.name}).to_string().into())
}
