use super::file::Font;
use crate::studio::crew::join;
use crate::studio::net::{LEFT, Trouble, address, body, client, get, is_known};
use reqwest::Url;
use serde::Deserialize;
use serde_json::Value;
use std::collections::BTreeMap;
use std::sync::{Arc, Mutex, PoisonError};

const SITE: &str = "https://fonts.google.com";
const FILES: &str = "https://fonts.gstatic.com";
const GUARD: &[u8] = b")]}'";
const MOST_LIST_BYTES: usize = 16 * 1024 * 1024;
const MOST_FONT_BYTES: usize = 16 * 1024 * 1024;
const MOST_FOUND: usize = 12;
const MOST_FILES: usize = 12;
const TITLE_SIZE: u32 = 72;
const WEIGHTS: [(&str, u16); 9] = [("Thin", 100), ("ExtraLight", 200), ("Light", 300), ("Regular", 400), ("Medium", 500), ("SemiBold", 600), ("Bold", 700), ("ExtraBold", 800), ("Black", 900)];
const USUAL: [u16; 6] = [400, 500, 600, 700, 800, 900];
const FREE: [(&str, &str); 3] = [("OFL.txt", "SIL OPEN FONT LICENSE"), ("LICENSE.txt", "Apache License"), ("UFL.txt", "UBUNTU FONT LICENCE")];
pub const OFFLINE: &str = "Google Fonts ist gerade nicht erreichbar. Nimm eine Schrift aus list_fonts und versuch es später noch einmal.";
const NOT_FREE: &str = "hat keine freie Lizenz und wird deshalb nicht geladen.";
const TOO_BIG: &str = "Diese Schrift ist zu groß. Nimm eine andere oder weniger Schnitte.";

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Family {
    family: String,
    #[serde(default)]
    category: String,
    #[serde(default)]
    popularity: u32,
    #[serde(default)]
    is_open_source: bool,
    #[serde(default)]
    fonts: BTreeMap<String, Value>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Listing {
    family_metadata_list: Vec<Family>,
}

#[derive(Deserialize)]
struct Text {
    filename: String,
    contents: String,
}

#[derive(Clone, Debug, Deserialize)]
struct FileRef {
    filename: String,
    url: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    #[serde(default)]
    files: Vec<Text>,
    #[serde(default)]
    file_refs: Vec<FileRef>,
}

#[derive(Deserialize)]
struct Download {
    manifest: Manifest,
}

pub struct Fetched {
    pub fonts: Vec<Font>,
    pub license: (String, String),
}

pub struct Google {
    site: String,
    files: String,
    known: Mutex<Option<Arc<Vec<Family>>>>,
}

impl Default for Google {
    fn default() -> Self {
        Self::at(SITE, FILES)
    }
}

fn told(trouble: Trouble) -> String {
    match trouble {
        Trouble::Left => LEFT.into(),
        Trouble::TooBig => TOO_BIG.into(),
        Trouble::Offline | Trouble::Status(_) => OFFLINE.into(),
    }
}

fn read<T: for<'de> Deserialize<'de>>(bytes: &[u8]) -> Result<T, String> {
    serde_json::from_slice(bytes.strip_prefix(GUARD).unwrap_or(bytes)).map_err(|_| OFFLINE.into())
}

fn cut(name: &str) -> Option<(&str, u16, bool)> {
    let (group, style) = name.rsplit('/').next()?.strip_suffix(".ttf")?.rsplit_once('-')?;
    if style == "Italic" {
        return Some((group, 400, true));
    }
    let (plain, italic) = style.strip_suffix("Italic").map_or((style, false), |plain| (plain, true));
    WEIGHTS.iter().find(|(known, _)| *known == plain).map(|(_, weight)| (group, *weight, italic))
}

fn unlike(group: &str) -> (u32, usize) {
    let size = group.split('_').find_map(|part| part.strip_suffix("pt")?.parse::<u32>().ok());
    (size.map_or(0, |size| size.abs_diff(TITLE_SIZE)), group.len())
}

fn chosen(refs: &[FileRef], wanted: &[u16], italic: bool) -> Vec<FileRef> {
    let cuts: Vec<(&FileRef, (&str, u16, bool))> = refs.iter().filter_map(|file| Some((file, cut(&file.filename)?))).collect();
    let Some(group) = cuts.iter().map(|(_, (group, ..))| *group).min_by_key(|group| unlike(group)) else { return refs.iter().take(1).cloned().collect() };
    let own: Vec<_> = cuts.into_iter().filter(|(_, (known, ..))| *known == group).collect();
    let fits = |weight: u16, is_italic: bool| if is_italic { italic && wanted.contains(&weight) } else { wanted.contains(&weight) };
    let picked: Vec<FileRef> = own.iter().filter(|(_, (_, weight, is_italic))| fits(*weight, *is_italic)).map(|(file, _)| (*file).clone()).take(MOST_FILES).collect();
    if picked.is_empty() { own.first().map(|(file, _)| (*file).clone()).into_iter().collect() } else { picked }
}

impl Family {
    fn line(&self) -> String {
        let weights: Vec<&str> = self.fonts.keys().filter(|key| !key.ends_with('i')).map(String::as_str).collect();
        let italic = if self.fonts.keys().any(|key| key.ends_with('i')) { ", kursiv" } else { "" };
        format!("- {} ({}): {}{italic}", self.family, self.category, weights.join(", "))
    }
}

impl Google {
    pub fn at(site: &str, files: &str) -> Self {
        Self { site: site.into(), files: files.into(), known: Mutex::default() }
    }

    async fn load(&self, url: Option<Url>, most: usize) -> Result<Vec<u8>, String> {
        let url = url.filter(|url| is_known(&[&self.site, &self.files], url)).ok_or(LEFT)?;
        let client = client(&[&self.site, &self.files]).map_err(told)?;
        let response = get(&client, url, "*/*").await.map_err(told)?;
        body(response, most).await.map_err(told)
    }

    async fn families(&self) -> Result<Arc<Vec<Family>>, String> {
        if let Some(known) = self.known.lock().unwrap_or_else(PoisonError::into_inner).clone() {
            return Ok(known);
        }
        let mut listing: Listing = read(&self.load(address(&self.site, &["metadata", "fonts"]), MOST_LIST_BYTES).await?)?;
        listing.family_metadata_list.sort_by_key(|family| family.popularity);
        let families = Arc::new(listing.family_metadata_list);
        *self.known.lock().unwrap_or_else(PoisonError::into_inner) = Some(families.clone());
        Ok(families)
    }

    pub async fn search(&self, wanted: &str) -> Result<String, String> {
        let words: Vec<String> = wanted.to_lowercase().split_whitespace().map(str::to_string).collect();
        let families = self.families().await?;
        let fits = |family: &&Family| {
            let text = format!("{} {}", family.family, family.category).to_lowercase();
            family.is_open_source && words.iter().all(|word| text.contains(word.as_str()))
        };
        let lines: Vec<String> = families.iter().filter(fits).take(MOST_FOUND).map(Family::line).collect();
        Ok(if lines.is_empty() { "Nichts gefunden. Such nach einem Namen oder nach sans serif, serif, display, handwriting oder monospace.".into() } else { format!("Beliebteste zuerst:\n{}\nLaden mit add.", lines.join("\n")) })
    }

    pub async fn fetch(&self, wanted: &str, weights: &[u16], italic: bool) -> Result<Fetched, String> {
        let families = self.families().await?;
        let family = families.iter().find(|family| family.family.eq_ignore_ascii_case(wanted)).ok_or_else(|| format!("„{wanted}“ gibt es bei Google Fonts nicht. Such mit search."))?;
        if !family.is_open_source {
            return Err(format!("„{}“ {NOT_FREE}", family.family));
        }
        let mut url = address(&self.site, &["download", "list"]).ok_or(OFFLINE)?;
        url.query_pairs_mut().append_pair("family", &family.family);
        let Manifest { files, file_refs } = read::<Download>(&self.load(Some(url), MOST_LIST_BYTES).await?)?.manifest;
        let free = |file: &Text| FREE.iter().any(|(name, words)| file.filename.eq_ignore_ascii_case(name) && file.contents.to_lowercase().contains(&words.to_lowercase()));
        let license = files.into_iter().find(free).ok_or_else(|| format!("„{}“ {NOT_FREE}", family.family))?;
        let picked = chosen(&file_refs, if weights.is_empty() { &USUAL } else { weights }, italic);
        let work = picked.iter().map(|file| {
            Box::pin(async move {
                let name = file.filename.rsplit('/').next().and_then(|name| name.rsplit_once('.')).map_or("Schrift", |(name, _)| name);
                Font::new(name, self.load(Url::parse(&file.url).ok(), MOST_FONT_BYTES).await?)
            }) as join::Work<'_, Result<Font, String>>
        });
        let fonts = join::all(work.collect()).await.into_iter().collect::<Result<Vec<_>, _>>()?;
        if fonts.is_empty() { Err(OFFLINE.into()) } else { Ok(Fetched { fonts, license: (license.filename, license.contents) }) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn refs(names: &[&str]) -> Vec<FileRef> {
        names.iter().map(|name| FileRef { filename: (*name).into(), url: String::new() }).collect()
    }

    fn names(files: Vec<FileRef>) -> Vec<String> {
        files.into_iter().map(|file| file.filename).collect()
    }

    #[test]
    fn the_plain_cut_for_titles_is_chosen() {
        let fraunces = refs(&["Fraunces-VariableFont_opsz,wght.ttf", "static/Fraunces_9pt-Bold.ttf", "static/Fraunces_72pt_Soft-Bold.ttf", "static/Fraunces_72pt-Bold.ttf", "static/Fraunces_72pt-BoldItalic.ttf", "static/Fraunces_72pt-Thin.ttf"]);
        assert_eq!(names(chosen(&fraunces, &USUAL, false)), ["static/Fraunces_72pt-Bold.ttf"]);
        assert_eq!(chosen(&fraunces, &[700], true).len(), 2);
        let roboto = refs(&["static/Roboto_Condensed-Bold.ttf", "static/Roboto-Regular.ttf", "static/Roboto-Bold.ttf", "static/Roboto-Italic.ttf"]);
        assert_eq!(names(chosen(&roboto, &USUAL, false)), ["static/Roboto-Regular.ttf", "static/Roboto-Bold.ttf"]);
        assert_eq!(names(chosen(&refs(&["Pacifico-Regular.ttf"]), &[700], false)), ["Pacifico-Regular.ttf"], "a single cut is better than none");
        assert_eq!(chosen(&refs(&["Nur-VariableFont_wght.ttf"]), &USUAL, false).len(), 1);
    }
}
