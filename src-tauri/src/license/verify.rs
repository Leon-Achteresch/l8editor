use base64::Engine;
use ring::signature::{ED25519, UnparsedPublicKey};

use super::{LicenseClaims, LicenseEnvelope};

const PRODUCT: &str = "l8editor-pro";

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum LicenseStatus {
    Licensed(LicenseClaims),
    UnlicensedBuild,
}

pub fn build_sells_pro() -> bool {
    option_env!("L8EDITOR_LICENSE_PUBLIC_KEY").is_some()
}

pub fn verify_current_build_license(license: &LicenseEnvelope) -> Result<LicenseStatus, String> {
    verify_license(
        license,
        option_env!("L8EDITOR_LICENSE_PUBLIC_KEY"),
        env!("L8EDITOR_BUILD_DATE"),
    )
}

pub fn verify_license(
    license: &LicenseEnvelope,
    public_key: Option<&str>,
    build_date: &str,
) -> Result<LicenseStatus, String> {
    let Some(public_key) = public_key else {
        return Ok(LicenseStatus::UnlicensedBuild);
    };
    let public_key = base64::engine::general_purpose::STANDARD
        .decode(public_key)
        .map_err(|_| "Der Lizenzschlüssel ist ungültig.".to_owned())?;
    let payload = base64::engine::general_purpose::URL_SAFE_NO_PAD
        .decode(&license.payload)
        .map_err(|_| "Die Lizenzdatei ist ungültig.".to_owned())?;
    let signature = base64::engine::general_purpose::STANDARD
        .decode(&license.signature)
        .map_err(|_| "Die Lizenzdatei ist ungültig.".to_owned())?;
    UnparsedPublicKey::new(&ED25519, public_key)
        .verify(&payload, &signature)
        .map_err(|_| "Die Lizenzsignatur ist ungültig.".to_owned())?;
    let claims: LicenseClaims = serde_json::from_slice(&payload)
        .map_err(|_| "Der Lizenzinhalt ist ungültig.".to_owned())?;
    if claims.product != PRODUCT {
        return Err("Die Lizenz gilt nicht für l8editor Pro.".to_owned());
    }
    if !valid_date(&claims.issued) || !valid_date(&claims.updates_until) {
        return Err("Die Lizenz enthält ein ungültiges Datum.".to_owned());
    }
    if claims.issued > claims.updates_until {
        return Err("Das Update-Fenster der Lizenz ist ungültig.".to_owned());
    }
    if build_date > claims.updates_until.as_str() {
        return Err("Das Update-Fenster dieser Lizenz ist abgelaufen.".to_owned());
    }
    Ok(LicenseStatus::Licensed(claims))
}

fn valid_date(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes
            .iter()
            .enumerate()
            .all(|(index, byte)| [4, 7].contains(&index) || byte.is_ascii_digit())
        && value[5..7]
            .parse::<u8>()
            .is_ok_and(|month| (1..=12).contains(&month))
        && value[8..10].parse::<u8>().is_ok_and(|day| {
            let Ok(year) = value[..4].parse::<u16>() else {
                return false;
            };
            let month = value[5..7].parse::<u8>().unwrap_or_default();
            let max_day = match month {
                2 if year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) => 29,
                2 => 28,
                4 | 6 | 9 | 11 => 30,
                1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
                _ => return false,
            };
            (1..=max_day).contains(&day)
        })
}

#[cfg(test)]
mod tests {
    use super::{LicenseStatus, verify_license};
    use crate::license::{LicenseClaims, LicenseEnvelope};
    use base64::Engine;
    use ring::signature::{Ed25519KeyPair, KeyPair};

    fn signed_license() -> (LicenseEnvelope, String) {
        let key = Ed25519KeyPair::from_seed_unchecked(&[7; 32]).expect("test seed is valid");
        let claims = LicenseClaims {
            product: "l8editor-pro".to_owned(),
            email: "buyer@example.com".to_owned(),
            issued: "2026-01-01".to_owned(),
            updates_until: "2027-01-01".to_owned(),
        };
        let payload = serde_json::to_vec(&claims).expect("claims serialize");
        let signature = key.sign(&payload);
        (
            LicenseEnvelope {
                payload: base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(payload),
                signature: base64::engine::general_purpose::STANDARD.encode(signature.as_ref()),
            },
            base64::engine::general_purpose::STANDARD.encode(key.public_key().as_ref()),
        )
    }

    #[test]
    fn accepts_valid_license_and_self_built_products() {
        let (license, public_key) = signed_license();
        assert!(matches!(
            verify_license(&license, Some(&public_key), "2026-12-01"),
            Ok(LicenseStatus::Licensed(_))
        ));
        assert_eq!(
            verify_license(&license, None, "2026-12-01"),
            Ok(LicenseStatus::UnlicensedBuild)
        );
    }

    #[test]
    fn rejects_tampered_license_and_expired_update_window() {
        let (mut license, public_key) = signed_license();
        license.payload.push('x');
        assert!(verify_license(&license, Some(&public_key), "2026-12-01").is_err());
        let (license, public_key) = signed_license();
        assert!(verify_license(&license, Some(&public_key), "2027-01-02").is_err());
        assert!(matches!(
            verify_license(&license, Some(&public_key), "2026-12-31"),
            Ok(LicenseStatus::Licensed(_))
        ));
    }

    #[test]
    fn accepts_license_bought_after_the_build_date() {
        let (license, public_key) = signed_license();
        assert!(matches!(
            verify_license(&license, Some(&public_key), "2025-12-31"),
            Ok(LicenseStatus::Licensed(_))
        ));
    }

    #[test]
    fn accepts_a_license_signed_by_the_website() {
        let key = Ed25519KeyPair::from_seed_unchecked(&[7; 32]).expect("test seed is valid");
        let public_key = base64::engine::general_purpose::STANDARD.encode(key.public_key().as_ref());
        let license = LicenseEnvelope {
            payload: "eyJwcm9kdWN0IjoibDhlZGl0b3ItcHJvIiwiZW1haWwiOiJraW1AZXhhbXBsZS5jb20iLCJpc3N1ZWQiOiIyMDI2LTEyLTEyIiwidXBkYXRlc1VudGlsIjoiMjAyNy0xMi0xMiJ9".into(),
            signature: "rBAWoQ+gSE2hS7+/GLxco6DbzmIWiPO+/2IS+vWs3cPt+eHtxzlMXS4DzviORyjYLmD/2hlC4Qz+Is8sUzjiBQ==".into(),
        };
        let Ok(LicenseStatus::Licensed(claims)) = verify_license(&license, Some(&public_key), "2026-12-01") else {
            panic!("website license must verify");
        };
        assert_eq!(claims.email, "kim@example.com");
        assert_eq!(claims.updates_until, "2027-12-12");
    }
}
