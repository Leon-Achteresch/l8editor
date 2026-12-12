use crate::l8engine::reaches_pro_command;
use serde_json::json;

#[test]
fn the_generic_engine_call_refuses_variants_directly_in_steps_and_in_scripts() {
    assert!(reaches_pro_command("variants.queue", &json!({})));
    assert!(reaches_pro_command("engine.batch", &json!({"steps": [{"command": "variants.queue"}]})));
    assert!(reaches_pro_command("file.runScript", &json!({"steps": [{"id": "variants.queue", "params": {}}]})));
    assert!(reaches_pro_command("script.run", &json!({"code": "app.executeCommand('variants.queue', {})"})));
    assert!(!reaches_pro_command("variants.plan", &json!({"rows": [["a", "Queue"]]})));
}
