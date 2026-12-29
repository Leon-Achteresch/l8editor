use super::Guidance;
use crate::ai::agent::{ToolHost, ToolOutput};
use serde_json::Value;

pub struct Guided<'a, T> {
    pub tools: &'a T,
    pub guidance: &'a Guidance,
}

impl<T: ToolHost + Sync> ToolHost for Guided<'_, T> {
    async fn run(&self, name: &str, input: &Value) -> Result<ToolOutput, String> {
        self.tools.run(name, input).await
    }

    async fn context(&self) -> Option<String> {
        self.tools.context().await.map(|context| context + &self.guidance.section())
    }

    async fn check_card(&self, name: &str, input: &Value) -> Result<(), String> {
        self.tools.check_card(name, input).await
    }
}
