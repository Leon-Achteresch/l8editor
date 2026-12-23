pub mod browser;
pub mod crash;
pub mod facts;
pub mod github_cli;
pub mod issues;
pub mod save;
pub mod send;
mod system;
#[cfg(test)]
mod fake_gh;
#[cfg(test)]
mod test_github;

pub const REPOSITORY: &str = "Leon-Achteresch/l8editor";
pub const GITHUB_API: &str = "https://api.github.com";
