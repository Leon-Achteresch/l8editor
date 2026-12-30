use crate::studio::files::{read_json, write_json};
use serde::{Deserialize, Serialize};
use std::path::Path;

const FILE: &str = "consents.json";

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Consents {
    pub google_fonts: bool,
}

pub fn read(studio: &Path) -> Consents {
    read_json(&studio.join(FILE)).ok().and_then(|found| found.ready()).unwrap_or_default()
}

pub fn set(studio: &Path, google_fonts: bool) -> Result<Consents, String> {
    let consents = Consents { google_fonts };
    write_json(&studio.join(FILE), &consents).map(|()| consents)
}
