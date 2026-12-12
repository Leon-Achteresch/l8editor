mod activation;
pub mod commands;
mod entitlement;
mod store;
mod trial;
mod types;
mod verify;

pub use entitlement::{AGENT_LOCKED, Licenses, MCP_LOCKED, VARIANTS_LOCKED};
pub use store::{load_license, save_license};
pub use types::{LicenseClaims, LicenseEnvelope};
pub use verify::{LicenseStatus, verify_current_build_license, verify_license};
