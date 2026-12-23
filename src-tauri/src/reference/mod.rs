mod analysis;
mod cache;
pub mod command;
mod events;
mod footage;
mod key_images;
mod music;
mod palette;
mod profile;
mod sample;
mod sheet;
mod shots;
mod text_area;

#[cfg(test)]
mod clip_tests;
#[cfg(test)]
#[path = "lab_tests.rs"]
mod lab;
#[cfg(test)]
mod scene_tests;
