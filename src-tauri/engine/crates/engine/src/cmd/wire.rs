use serde_json::Value;

// JavaScript JSON.stringify writes 42.0 as 42. Keep exact values and object/array
// structure, allowing only this lossless numeric representation change. Never
// round IDs or accept a tolerance between distinct floating-point style values.
pub(crate) fn equivalent(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(a), Value::Number(b)) => {
            const MAX_SAFE_INTEGER: f64 = 9_007_199_254_740_991.0;
            a == b || (a.is_f64() != b.is_f64() && a.as_f64().zip(b.as_f64()).is_some_and(|(a, b)| a == b && a.fract() == 0.0 && a.abs() <= MAX_SAFE_INTEGER))
        }
        (Value::Array(a), Value::Array(b)) => a.len() == b.len() && a.iter().zip(b).all(|(a, b)| equivalent(a, b)),
        (Value::Object(a), Value::Object(b)) => a.len() == b.len() && a.iter().all(|(key, a)| b.get(key).is_some_and(|b| equivalent(a, b))),
        _ => a == b,
    }
}
