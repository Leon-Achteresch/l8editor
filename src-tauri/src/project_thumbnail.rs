use l8engine_automation::{Backend, base64};
use l8engine_engine::{project::ItemId, time::Tick};
use serde_json::{Value, json};

pub fn thumbnail(backend: &mut Backend, params: Value) -> Result<Value, String> {
    let id = params["item"].as_u64().ok_or("Ungültiges Projektelement")?;
    let session = backend.session().ok_or("Keine lokale Engine-Sitzung")?;
    let Some(job) = session.thumbnail_job(ItemId(id), Tick(0), 256) else {
        return Ok(Value::Null);
    };
    let (width, height, rgba) = job().ok_or("Medium konnte nicht gelesen werden")?;
    let png =
        l8engine_automation::encode_png(width, height, rgba, 256).map_err(|e| e.to_string())?;
    Ok(json!({"src": format!("data:image/png;base64,{}", base64::encode(&png)), "time": 0}))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_a_bounded_png_without_changing_the_active_comp() {
        let mut backend = Backend::headless(l8engine_host::session());
        backend
            .exec("comp.new", json!({"width":640,"height":360}))
            .unwrap();
        let id = backend.session().unwrap().active_comp_id().unwrap();
        let result = thumbnail(&mut backend, json!({"item":id.0})).unwrap();
        assert!(
            result["src"]
                .as_str()
                .unwrap()
                .starts_with("data:image/png;base64,")
        );
        assert_eq!(backend.session().unwrap().active_comp_id(), Some(id));
        assert!(thumbnail(&mut backend, json!({"item":-1})).is_err());
        assert_eq!(
            thumbnail(&mut backend, json!({"item":999999})).unwrap(),
            Value::Null
        );
    }
}
