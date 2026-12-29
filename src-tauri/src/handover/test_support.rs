use super::accept::Package;
use super::archive::Writer;
use super::manifest::Note;
use super::names::{MANIFEST_ENTRY, PROJECT_ENTRY};
use super::pack::{Plan, Source, pack};
use super::progress::Progress;
use super::{Failure, Outcome};
use l8engine_automation::Backend;
use l8engine_engine::project::{Footage, FootageKind, ItemKind, Project};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::fs::File;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;

pub fn backend() -> Backend {
    Backend::headless(l8engine_host::session())
}

pub fn exec(backend: &mut Backend, command: &str, params: Value) -> Value {
    backend.exec(command, params).unwrap_or_else(|error| panic!("{command}: {error}"))
}

pub fn source(backend: &mut Backend) -> Source {
    Source::capture(backend.session().unwrap())
}

pub fn plan(backend: &mut Backend, used_only: bool) -> Plan {
    Plan::new(&source(backend), used_only).unwrap()
}

pub fn pack_to(plan: &Plan, note: Note, target: &Path) -> Outcome<u64> {
    pack(plan, note, target, &mut Progress::new(&AtomicBool::new(false), &|_, _| {}))
}

pub fn accept_from(package: &Path, folder: &Path) -> Outcome<PathBuf> {
    Package::open(package)?.accept(folder, &mut Progress::new(&AtomicBool::new(false), &|_, _| {}))
}

pub fn message<T>(outcome: Outcome<T>) -> String {
    match outcome {
        Err(Failure::Message(message)) => message,
        Err(Failure::Cancelled) => "cancelled".into(),
        Ok(_) => panic!("must be refused"),
    }
}

pub fn listing(folder: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(folder).unwrap().map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned()).collect();
    names.sort();
    names
}

pub fn write(path: &Path, data: &[u8]) -> String {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, data).unwrap();
    path.to_string_lossy().into_owned()
}

pub fn picture(path: &Path, color: [u8; 4]) -> String {
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    image::RgbaImage::from_fn(16, 16, |x, y| image::Rgba([color[0], color[1].wrapping_add(x as u8 * 8), color[2].wrapping_add(y as u8 * 8), color[3]]))
        .save(path)
        .unwrap();
    path.to_string_lossy().into_owned()
}

pub fn footage_project(path: &str) -> Project {
    let mut project = Project::default();
    let footage = Footage { path: path.into(), kind: FootageKind::Still, width: 4, height: 4, has_video: true, ..Default::default() };
    project.add_item("Bild", Default::default(), None, ItemKind::Footage(footage));
    project
}

pub fn first_footage(project: &Project) -> &Footage {
    project.items.values().find_map(|item| if let ItemKind::Footage(footage) = &item.kind { Some(footage) } else { None }).unwrap()
}

pub struct Forged {
    pub project: String,
    pub files: Vec<(String, Vec<u8>)>,
    pub change: fn(&mut Value),
}

impl Forged {
    pub fn new(project: &Project, files: &[(&str, &[u8])]) -> Self {
        Self { project: project.to_json(), files: files.iter().map(|(name, data)| (name.to_string(), data.to_vec())).collect(), change: |_| {} }
    }

    pub fn save(&self, path: &Path) {
        let mut writer = Writer::new(File::create(path).unwrap());
        let entries: Vec<(&str, &[u8])> =
            self.files.iter().map(|(name, data)| (name.as_str(), data.as_slice())).chain([(PROJECT_ENTRY, self.project.as_bytes())]).collect();
        let records: Vec<Value> =
            entries.iter().map(|(name, data)| json!({"path": name, "size": data.len(), "sha256": format!("{:x}", Sha256::digest(data))})).collect();
        let mut manifest = json!({
            "format": "l8editor-handover", "version": 1, "engine": "0.0.1", "schema": 1, "name": "Film", "createdAt": 1_766_430_000u64,
            "note": {}, "missing": [], "fonts": [], "files": records,
        });
        (self.change)(&mut manifest);
        for (name, mut data) in entries {
            writer.add(name, data.len() as u64, &mut data, &mut |_| true).unwrap();
        }
        let manifest = manifest.to_string();
        writer.add(MANIFEST_ENTRY, manifest.len() as u64, &mut manifest.as_bytes(), &mut |_| true).unwrap();
        writer.finish().unwrap();
    }
}

pub fn tone() -> Vec<u8> {
    let samples: Vec<u8> = (0..24_000).flat_map(|index| (((index as f32 * 0.06).sin() * 12_000.0) as i16).to_le_bytes()).collect();
    let mut wav = b"RIFF".to_vec();
    wav.extend((36 + samples.len() as u32).to_le_bytes());
    wav.extend(b"WAVEfmt ");
    wav.extend(16u32.to_le_bytes());
    wav.extend([1, 0, 1, 0]);
    wav.extend(48_000u32.to_le_bytes());
    wav.extend(96_000u32.to_le_bytes());
    wav.extend([2, 0, 16, 0]);
    wav.extend(b"data");
    wav.extend((samples.len() as u32).to_le_bytes());
    wav.extend(samples);
    wav
}

pub fn font(family: &str, permission: u16) -> Vec<u8> {
    let words = |values: &[u16]| -> Vec<u8> { values.iter().flat_map(|value| value.to_be_bytes()).collect() };
    let mut characters = words(&[4, 0, 0, 4, 4, 1, 0]);
    characters.extend(words(&[0x5A, 0xFFFF, 0, 0x41, 0xFFFF, 0, 1, 4, 0]));
    characters.extend(vec![0, 1].repeat(26));
    let length = characters.len() as u16;
    characters[2..4].copy_from_slice(&length.to_be_bytes());
    let mut cmap = words(&[0, 1, 3, 1, 0, 12]);
    cmap.extend(characters);
    let mut glyf = words(&[1, 100, 0, 500, 600, 2, 0]);
    glyf.extend([1, 1, 1]);
    glyf.extend(words(&[100, 400, (-200i16) as u16, 0, 0, 600]));
    glyf.push(0);
    let loca = words(&[0, 0, (glyf.len() / 2) as u16]);
    let mut head = words(&[1, 0, 1, 0, 0, 0, 0x5F0F, 0x3CF5, 0, 1000]);
    head.extend([0; 16]);
    head.extend(words(&[100, 0, 500, 600, 0, 8, 2, 0, 0]));
    let mut hhea = words(&[1, 0, 800, (-200i16) as u16, 0, 600, 0, 0, 500, 1, 0, 0]);
    hhea.extend([0; 8]);
    hhea.extend(words(&[0, 2]));
    let maxp = words(&[1, 0, 2, 3, 1, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0]);
    let mut os2 = words(&[0, 600, 400, 5, permission]);
    os2.resize(78, 0);
    let strings: Vec<Vec<u8>> = [family, "Regular"].iter().map(|text| text.encode_utf16().flat_map(u16::to_be_bytes).collect()).collect();
    let mut name = words(&[0, 2, 30]);
    name.extend(words(&[3, 1, 0x409, 1, strings[0].len() as u16, 0]));
    name.extend(words(&[3, 1, 0x409, 2, strings[1].len() as u16, strings[0].len() as u16]));
    name.extend(strings.concat());
    let hmtx = words(&[600, 0, 600, 0]);
    let tables = [
        (b"OS/2", os2),
        (b"cmap", cmap),
        (b"glyf", glyf),
        (b"head", head),
        (b"hhea", hhea),
        (b"hmtx", hmtx),
        (b"loca", loca),
        (b"maxp", maxp),
        (b"name", name),
    ];
    let mut out = words(&[1, 0, tables.len() as u16, 128, 3, 16]);
    let mut body = vec![];
    for (tag, data) in &tables {
        out.extend(*tag);
        out.extend([0; 4]);
        out.extend((12 + 16 * tables.len() as u32 + body.len() as u32).to_be_bytes());
        out.extend((data.len() as u32).to_be_bytes());
        body.extend(data);
        body.resize(body.len().next_multiple_of(4), 0);
    }
    out.extend(body);
    out
}
