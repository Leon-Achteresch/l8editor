use super::find::Online;
use super::store::{self, Skill};
use super::{Looked, Preview};
use crate::studio::Studio;
use crate::studio::commands::{root, work};
use crate::studio::consent::{self, Consents, Topic};
use serde::Serialize;
use tauri::{AppHandle, State};

const KEY: &str = "skills";
const PAGE: &str = "https://www.skills.sh/";

#[derive(Serialize)]
pub struct Search {
    skills: Vec<Skill>,
    page: &'static str,
}

#[tauri::command]
pub async fn studio_skills(app: AppHandle, studio: State<'_, Studio>) -> Result<Vec<Skill>, String> {
    work(&app, &studio, KEY, |root| Ok(store::all(root))).await
}

#[tauri::command]
pub async fn studio_skill_search(app: AppHandle, studio: State<'_, Studio>, text: String) -> Result<Search, String> {
    let wanted = text.to_lowercase();
    let fits = move |skill: &Skill| format!("{} {}", skill.name, skill.description).to_lowercase().contains(wanted.trim());
    let skills = work(&app, &studio, KEY, move |root| Ok(store::all(root).into_iter().filter(fits).collect())).await?;
    Ok(Search { skills, page: PAGE })
}

#[tauri::command]
pub async fn studio_skill_find(studio: State<'_, Studio>, text: String) -> Result<Online, String> {
    studio.skills.find(&text).await
}

#[tauri::command]
pub async fn studio_skill_consent(app: AppHandle, studio: State<'_, Studio>) -> Result<Consents, String> {
    work(&app, &studio, consent::KEY, |root| Ok(consent::read(root))).await
}

#[tauri::command]
pub async fn studio_skill_consent_set(app: AppHandle, studio: State<'_, Studio>, github_skills: bool) -> Result<Consents, String> {
    work(&app, &studio, consent::KEY, move |root| consent::set(root, Topic::GithubSkills, github_skills)).await
}

#[tauri::command]
pub async fn studio_skill_preview(app: AppHandle, studio: State<'_, Studio>, source: String) -> Result<Looked, String> {
    studio.skills.preview(&root(&app), &source).await
}

#[tauri::command]
pub async fn studio_skill_update(app: AppHandle, studio: State<'_, Studio>, name: String) -> Result<Preview, String> {
    studio.skills.update(&root(&app), &name).await
}

#[tauri::command]
pub async fn studio_skill_add(app: AppHandle, studio: State<'_, Studio>, preview: String) -> Result<Skill, String> {
    let shelf = studio.skills.clone();
    work(&app, &studio, KEY, move |root| shelf.add(root, &preview)).await
}

#[tauri::command]
pub async fn studio_skill_remove(app: AppHandle, studio: State<'_, Studio>, name: String) -> Result<(), String> {
    work(&app, &studio, KEY, move |root| store::remove(root, &name)).await
}

#[tauri::command]
pub async fn studio_skill_enable(app: AppHandle, studio: State<'_, Studio>, name: String, enabled: bool) -> Result<Skill, String> {
    work(&app, &studio, KEY, move |root| store::enable(root, &name, enabled)).await
}
