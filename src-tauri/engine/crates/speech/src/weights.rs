//! A safetensors reader that reads one tensor at a time, so loading never holds the file twice.

use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;

use candle_core::{DType, Device, Tensor};
use serde::Deserialize;

use crate::{Error, Result};

const MAX_HEADER: u64 = 16 * 1024 * 1024;

#[derive(Deserialize)]
struct Entry {
    dtype: String,
    shape: Vec<usize>,
    data_offsets: [u64; 2],
}

pub struct Weights {
    file: File,
    data: u64,
    entries: HashMap<String, Entry>,
}

fn bad(message: impl Into<String>) -> Error {
    Error::Weights(message.into())
}

impl Weights {
    pub fn open(path: &Path) -> Result<Weights> {
        let read = |e: std::io::Error| bad(format!("{}: {e}", path.display()));
        let mut file = File::open(path).map_err(read)?;
        let total = file.metadata().map_err(read)?.len();
        let mut length = [0; 8];
        file.read_exact(&mut length).map_err(read)?;
        let length = u64::from_le_bytes(length);
        if length > MAX_HEADER || length + 8 > total {
            return Err(bad("the file is not a safetensors checkpoint"));
        }
        let mut header = vec![0; length as usize];
        file.read_exact(&mut header).map_err(read)?;
        let mut header: HashMap<String, serde_json::Value> = serde_json::from_slice(&header).map_err(|e| bad(e.to_string()))?;
        header.remove("__metadata__");
        let data = length + 8;
        let mut entries = HashMap::with_capacity(header.len());
        for (name, value) in header {
            let entry: Entry = serde_json::from_value(value).map_err(|e| bad(format!("`{name}`: {e}")))?;
            let [from, to] = entry.data_offsets;
            if from > to || to > total - data {
                return Err(bad(format!("`{name}` lies outside the file")));
            }
            entries.insert(name, entry);
        }
        Ok(Weights { file, data, entries })
    }

    pub fn contains(&self, name: &str) -> bool {
        self.entries.contains_key(name)
    }

    pub fn shape(&self, name: &str) -> Result<&[usize]> {
        self.entries.get(name).map(|e| e.shape.as_slice()).ok_or_else(|| bad(format!("missing tensor `{name}`")))
    }

    pub fn get(&mut self, name: &str, shape: &[usize]) -> Result<Tensor> {
        if self.shape(name)? != shape {
            return Err(bad(format!("`{name}` has shape {:?}, expected {shape:?}", self.shape(name)?)));
        }
        let entry = self.entries.get(name).ok_or_else(|| bad(format!("missing tensor `{name}`")))?;
        let dtype = match entry.dtype.as_str() {
            "F32" => DType::F32,
            "F16" => DType::F16,
            other => return Err(bad(format!("`{name}` has unsupported dtype {other}"))),
        };
        let [from, to] = entry.data_offsets;
        let mut bytes = vec![0; (to - from) as usize];
        if bytes.len() != shape.iter().product::<usize>() * dtype.size_in_bytes() {
            return Err(bad(format!("`{name}` has the wrong size")));
        }
        self.file.seek(SeekFrom::Start(self.data + from)).and_then(|_| self.file.read_exact(&mut bytes)).map_err(|e| bad(format!("`{name}`: {e}")))?;
        let tensor = Tensor::from_raw_buffer(&bytes, dtype, shape, &Device::Cpu)?;
        drop(bytes);
        let tensor = tensor.to_dtype(DType::F32)?;
        if !tensor.abs()?.sum_all()?.to_scalar::<f32>()?.is_finite() {
            return Err(bad(format!("`{name}` contains NaN or infinity")));
        }
        Ok(tensor)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn checkpoint(dir: &Path, tensors: &[(&str, Tensor)]) -> std::path::PathBuf {
        let path = dir.join("w.safetensors");
        let map: HashMap<String, Tensor> = tensors.iter().map(|(n, t)| (n.to_string(), t.clone())).collect();
        candle_core::safetensors::save(&map, &path).unwrap();
        path
    }

    #[test]
    fn reads_single_tensors_and_widens_half_precision() {
        let dir = tempfile::tempdir().unwrap();
        let a = Tensor::new(&[[1.0f32, 2.0, 3.0], [4.0, 5.0, 6.5]], &Device::Cpu).unwrap();
        let path = checkpoint(dir.path(), &[("a", a.clone()), ("half", a.to_dtype(DType::F16).unwrap())]);
        let mut w = Weights::open(&path).unwrap();
        for name in ["a", "half"] {
            assert_eq!(w.get(name, &[2, 3]).unwrap().to_vec2::<f32>().unwrap(), a.to_vec2::<f32>().unwrap());
        }
        assert!(w.contains("a") && !w.contains("b"));
        assert!(matches!(w.get("a", &[3, 2]), Err(Error::Weights(_))));
        assert!(matches!(w.get("b", &[1]), Err(Error::Weights(_))));
    }

    #[test]
    fn broken_files_and_values_are_errors() {
        let dir = tempfile::tempdir().unwrap();
        let path = checkpoint(dir.path(), &[("n", Tensor::new(&[1.0f32, f32::NAN], &Device::Cpu).unwrap())]);
        assert!(Weights::open(&path).unwrap().get("n", &[2]).is_err());
        let bytes = std::fs::read(&path).unwrap();
        for cut in [0, 4, 12, bytes.len() - 4] {
            std::fs::write(&path, &bytes[..cut]).unwrap();
            assert!(Weights::open(&path).is_err(), "{cut}");
        }
        assert!(Weights::open(&dir.path().join("absent")).is_err());
    }
}
