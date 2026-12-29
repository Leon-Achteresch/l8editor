//! `cargo run --release -p l8engine-speech --example transcribe -- MODEL_DIR LANGUAGE|auto FILE.wav...` prints one JSON line per 16 kHz mono file.
#[cfg(not(target_arch = "wasm32"))]
fn main() -> Result<(), Box<dyn std::error::Error>> {
    use l8engine_speech::{Generation, Whisper};
    let mut args = std::env::args().skip(1);
    let dir = std::path::PathBuf::from(args.next().ok_or("missing the model folder")?);
    let language = args.next().filter(|l| l != "auto");
    let started = std::time::Instant::now();
    let generation = Generation::parse(&std::fs::read(dir.join("generation_config.json"))?)?;
    let whisper = Whisper::load(&dir.join("model.safetensors"), &std::fs::read(dir.join("vocab.json"))?, generation)?;
    eprintln!("loaded in {:.2} s", started.elapsed().as_secs_f64());
    for file in args {
        let wav = std::fs::read(&file)?;
        let pcm: Vec<i16> = wav.get(44..).unwrap_or_default().chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]])).collect();
        let started = std::time::Instant::now();
        let transcript = whisper.transcribe(&pcm, language.as_deref(), &|_| true)?;
        println!("{}", serde_json::json!({"file": file, "seconds": started.elapsed().as_secs_f64(), "transcript": transcript}));
    }
    Ok(())
}

#[cfg(target_arch = "wasm32")]
fn main() {}
