use std::time::Duration;
use std::time::{SystemTime, UNIX_EPOCH};

const SERVICE: &str = "com.leon.l8editor.license";
const ACCOUNT: &str = "trial-started";
const TRIAL_SECONDS: u64 = 14 * 24 * 60 * 60;
const STORAGE_ERROR: &str = "Der System-Schlüsselbund ist nicht verfügbar.";
const KEYCHAIN_TIMEOUT: Duration = Duration::from_secs(30);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TrialStatus {
    Active { seconds_remaining: u64 },
    Expired,
}

fn trial_status_at(started_at: u64, now: u64) -> TrialStatus {
    if now < started_at {
        return TrialStatus::Expired;
    }
    let elapsed = now.saturating_sub(started_at);
    let remaining = TRIAL_SECONDS.saturating_sub(elapsed);
    if remaining == 0 {
        TrialStatus::Expired
    } else {
        TrialStatus::Active {
            seconds_remaining: remaining,
        }
    }
}

pub async fn trial_status() -> Result<TrialStatus, String> {
    tokio::time::timeout(
        KEYCHAIN_TIMEOUT,
        tauri::async_runtime::spawn_blocking(|| {
            let entry =
                keyring::Entry::new(SERVICE, ACCOUNT).map_err(|_| STORAGE_ERROR.to_owned())?;
            let started_at = match entry.get_password() {
                Ok(value) => value.parse::<u64>().map_err(|_| STORAGE_ERROR.to_owned())?,
                Err(keyring::Error::NoEntry) => {
                    let now = SystemTime::now()
                        .duration_since(UNIX_EPOCH)
                        .map_err(|_| STORAGE_ERROR.to_owned())?
                        .as_secs();
                    entry
                        .set_password(&now.to_string())
                        .map_err(|_| STORAGE_ERROR.to_owned())?;
                    now
                }
                Err(_) => return Err(STORAGE_ERROR.to_owned()),
            };
            let now = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_err(|_| STORAGE_ERROR.to_owned())?
                .as_secs();
            Ok(trial_status_at(started_at, now))
        }),
    )
    .await
    .map_err(|_| STORAGE_ERROR.to_owned())?
    .map_err(|_| STORAGE_ERROR.to_owned())?
}

#[cfg(test)]
mod tests {
    use super::{TrialStatus, trial_status_at};

    #[test]
    fn trial_expires_after_fourteen_days() {
        assert_eq!(
            trial_status_at(10, 10),
            TrialStatus::Active {
                seconds_remaining: 1_209_600
            }
        );
        assert_eq!(
            trial_status_at(10, 1_209_609),
            TrialStatus::Active {
                seconds_remaining: 1
            }
        );
        assert_eq!(trial_status_at(10, 1_209_610), TrialStatus::Expired);
    }

    #[test]
    fn clock_rollback_expires_trial_instead_of_extending_it() {
        assert_eq!(trial_status_at(100, 50), TrialStatus::Expired);
    }
}
