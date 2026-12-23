use super::{Result, invalid, types::Config};
use l8engine_project::Expression;
use l8engine_time::Tick;

const PREFIX: &str = "// l8editor.cycle.v1 ";
pub(super) const MAX_SECONDS: f64 = 86_400.0;
pub(super) const MIN_PERIOD: f64 = 0.001;

pub(super) fn seconds(value: f64, period: bool) -> Result<Tick> {
    if !value.is_finite() || value.abs() > MAX_SECONDS || (period && value < MIN_PERIOD) {
        return Err(invalid("Periode: 0,001–86400 s; Versatz: −86400 bis 86400 s. Nur endliche Kompositionssekunden."));
    }
    Ok(Tick::from_seconds_f64(value))
}
pub(super) fn tick(value: &str) -> Result<Tick> {
    let n = value.parse::<i64>().map_err(|_| invalid("Ungültige Tickidentität."))?;
    if n.to_string() != value || n.unsigned_abs() > Tick::from_seconds_f64(MAX_SECONDS).0 as u64 {
        return Err(invalid("Tickidentität außerhalb des unterstützten Tagesbereichs."));
    }
    Ok(Tick(n))
}
pub(super) fn generate(c: &Config) -> Result<String> {
    let start = tick(&c.start_comp_tick)?.seconds();
    let end = tick(&c.end_comp_tick)?.seconds();
    let period = tick(&c.period_tick)?.seconds();
    let offset = tick(&c.offset_tick)?.seconds();
    seconds(period, true)?;
    seconds(offset, false)?;
    if end - start < MIN_PERIOD {
        return Err(invalid("Keyframe-Bereich muss mindestens 0,001 Kompositionssekunden umfassen."));
    }
    let header = serde_json::to_string(c).map_err(|_| invalid("Loopkonfiguration nicht serialisierbar."))?;
    // Same positive-modulo cycle sampling as the existing loopIn/Out prelude,
    // with an explicit window/period/phase. thisProperty.valueAtTime is pre-expression.
    Ok(format!(
        "{PREFIX}{header}\nvar period = {period:?};\nvar phase = ((time - {start:?} - ({offset:?})) % period + period) % period;\nthisProperty.valueAtTime({start:?} + phase / period * ({end:?} - {start:?}));"
    ))
}
pub(super) fn owned(expression: &Option<Expression>) -> Result<Option<Config>> {
    let Some(e) = expression else { return Ok(None) };
    if !e.enabled {
        return Err(invalid("Vorhandene deaktivierte Expression nicht überschreiben. Zuerst separat entfernen."));
    }
    let header =
        e.text.lines().next().and_then(|line| line.strip_prefix(PREFIX)).ok_or_else(|| invalid("Vorhandene fremde Expression wird nicht überschrieben."))?;
    let config: Config = serde_json::from_str(header).map_err(|_| invalid("Geänderte Loop-Expression zuerst separat prüfen."))?;
    if generate(&config)? != e.text {
        return Err(invalid("Manuell geänderte Loop-Expression wird nicht überschrieben."));
    }
    Ok(Some(config))
}
