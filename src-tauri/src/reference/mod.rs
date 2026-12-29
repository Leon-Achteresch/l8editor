mod analysis;
mod cache;
pub mod command;
pub mod compare;
pub mod composition;
mod events;
pub mod film;
pub mod footage;
mod key_images;
mod measures;
mod music;
pub mod palette;
mod profile;
mod sample;
pub mod sheet;
mod shots;
mod suggestions;
mod text_area;

#[cfg(test)]
pub(crate) mod clip_tests;
#[cfg(test)]
#[path = "lab_tests.rs"]
mod lab;
#[cfg(test)]
mod scene_tests;
