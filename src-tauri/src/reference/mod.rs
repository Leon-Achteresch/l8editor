mod analysis;
mod cache;
pub mod command;
pub mod compare;
mod composition;
mod events;
mod film;
mod footage;
mod key_images;
mod measures;
mod music;
mod palette;
mod profile;
mod sample;
mod sheet;
mod shots;
mod suggestions;
mod text_area;

#[cfg(test)]
mod clip_tests;
#[cfg(test)]
#[path = "lab_tests.rs"]
mod lab;
#[cfg(test)]
mod scene_tests;
