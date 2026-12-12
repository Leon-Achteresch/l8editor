use super::trial::{TrialStatus, now_secs, trial_started, trial_status_at};
use super::verify::build_sells_pro;
use super::{LicenseClaims, LicenseEnvelope, LicenseStatus, load_license, verify_current_build_license};
use serde::Serialize;
use tokio::sync::Mutex;

const SECONDS_PER_DAY: u64 = 24 * 60 * 60;
pub const AGENT_LOCKED: &str = "Der KI-Agent gehört zu l8editor Pro, und die Testphase ist abgelaufen. Unter Einstellungen → Lizenz kannst du Pro kaufen oder eine Lizenz eingeben.";
pub const VARIANTS_LOCKED: &str = "Varianten aus CSV gehören zu l8editor Pro, und die Testphase ist abgelaufen. Unter Einstellungen → Lizenz kannst du Pro kaufen oder eine Lizenz eingeben.";
pub const MCP_LOCKED: &str = "Bearbeiten über MCP gehört zu l8editor Pro, und die Testphase ist abgelaufen. Lesen bleibt frei. In l8editor unter Einstellungen → Lizenz Pro kaufen oder eine Lizenz eingeben.";

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Snapshot {
    SelfBuilt,
    Licensed(LicenseClaims),
    Trial { started_at: u64, problem: Option<String> },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "state", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Entitlement {
    SelfBuilt,
    Licensed { email: String, updates_until: String },
    Trial {
        days_left: u64,
        #[serde(skip_serializing_if = "Option::is_none")]
        license_problem: Option<String>,
    },
    Expired {
        #[serde(skip_serializing_if = "Option::is_none")]
        license_problem: Option<String>,
    },
}

impl Entitlement {
    pub fn pro(&self) -> bool {
        !matches!(self, Entitlement::Expired { .. })
    }
}

pub fn entitlement_at(snapshot: &Snapshot, now: u64) -> Entitlement {
    match snapshot {
        Snapshot::SelfBuilt => Entitlement::SelfBuilt,
        Snapshot::Licensed(claims) => Entitlement::Licensed { email: claims.email.clone(), updates_until: claims.updates_until.clone() },
        Snapshot::Trial { started_at, problem } => {
            let license_problem = problem.clone();
            match trial_status_at(*started_at, now) {
                TrialStatus::Active { seconds_remaining } => Entitlement::Trial { days_left: seconds_remaining.div_ceil(SECONDS_PER_DAY), license_problem },
                TrialStatus::Expired => Entitlement::Expired { license_problem },
            }
        }
    }
}

#[derive(Default)]
pub struct Licenses {
    snapshot: Mutex<Option<Snapshot>>,
}

impl Licenses {
    pub async fn entitlement(&self) -> Result<Entitlement, String> {
        let mut snapshot = self.snapshot.lock().await;
        if snapshot.is_none() {
            *snapshot = Some(load_snapshot().await?);
        }
        let current = snapshot.as_ref().ok_or("Lizenz nicht lesbar")?;
        Ok(entitlement_at(current, now_secs()?))
    }

    pub async fn require_pro(&self, locked: &str) -> Result<(), String> {
        if self.entitlement().await?.pro() { Ok(()) } else { Err(locked.to_owned()) }
    }

    pub async fn remember(&self, claims: LicenseClaims) {
        *self.snapshot.lock().await = Some(Snapshot::Licensed(claims));
    }
}

async fn load_snapshot() -> Result<Snapshot, String> {
    if !build_sells_pro() {
        return Ok(Snapshot::SelfBuilt);
    }
    let problem = match load_license().await? {
        None => None,
        Some(envelope) => match verify_current_build_license(&envelope) {
            Ok(LicenseStatus::Licensed(claims)) => return Ok(Snapshot::Licensed(claims)),
            Ok(LicenseStatus::UnlicensedBuild) => None,
            Err(problem) => Some(problem),
        },
    };
    Ok(Snapshot::Trial { started_at: trial_started().await?, problem })
}

pub fn parse_key(text: &str) -> Result<LicenseEnvelope, String> {
    let text = text.trim_start_matches('\u{feff}').trim();
    if text.starts_with('{') {
        return serde_json::from_str(text).map_err(|_| "Die Lizenz ist ungültig.".to_owned());
    }
    let text: String = text.chars().filter(|c| !c.is_whitespace()).collect();
    let (payload, signature) = text.split_once('.').ok_or("Der Lizenzschlüssel ist ungültig.")?;
    if payload.is_empty() || signature.is_empty() || signature.contains('.') {
        return Err("Der Lizenzschlüssel ist ungültig.".into());
    }
    Ok(LicenseEnvelope { payload: payload.to_owned(), signature: signature.to_owned() })
}

#[cfg(test)]
#[path = "entitlement_tests.rs"]
mod tests;
