use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::Comp;

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct AddonSource {
    pub id: String,
    pub values: Map<String, Value>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub media: Vec<String>,
    #[serde(default)]
    pub print: u64,
}

impl AddonSource {
    pub fn map_media(&mut self, change: impl Fn(u64) -> u64) {
        for name in &self.media {
            let items = match self.values.get_mut(name) {
                Some(Value::Array(items)) => items.as_mut_slice(),
                Some(single) => std::slice::from_mut(single),
                None => continue,
            };
            for item in items {
                if let Some(id) = item.as_u64() {
                    *item = change(id).into();
                }
            }
        }
    }
}

impl Comp {
    fn addon_print(&self) -> u64 {
        let bytes = serde_json::to_vec(&(&self.layers, self.width, self.height, self.duration)).unwrap_or_default();
        bytes.iter().fold(0xcbf2_9ce4_8422_2325, |hash, byte| (hash ^ u64::from(*byte)).wrapping_mul(0x0100_0000_01b3)) >> 12
    }

    pub fn addon_edited(&self) -> bool {
        self.addon.as_ref().is_some_and(|addon| addon.print != self.addon_print())
    }

    pub fn keep_addon(&mut self, change: impl FnOnce(&mut Comp)) {
        let edited = self.addon_edited();
        change(self);
        if !edited && let Some(addon) = self.addon.take() {
            self.set_addon(*addon);
        }
    }

    pub fn set_addon(&mut self, mut addon: AddonSource) {
        addon.print = self.addon_print();
        self.addon = Some(Box::new(addon));
    }
}
