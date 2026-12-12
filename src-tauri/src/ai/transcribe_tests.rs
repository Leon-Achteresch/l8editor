use super::*;
use crate::ai::test_server::serve;

const SRT: &str = "1\n00:00:00,000 --> 00:00:01,500\nHallo Welt\n";
const WAV: &[u8] = b"RIFF-speech-bytes";

fn run(endpoint: &Endpoint, model: &str, wav: &[u8]) -> Result<String, String> {
    tauri::async_runtime::block_on(transcribe(endpoint, model, wav))
}

#[test]
fn uploads_the_mix_as_multipart_and_returns_the_srt() {
    let served = serve(Protocol::OpenAiCompatible, "200 OK", "application/x-subrip", SRT, false);
    assert_eq!(run(&served.endpoint, " whisper-1 ", WAV).unwrap(), SRT);
    let sent = served.request.recv().unwrap();
    assert!(sent.starts_with("POST /v1/audio/transcriptions "));
    assert!(sent.contains("authorization: Bearer sk-test-key-1234"));
    assert!(sent.contains(&format!("multipart/form-data; boundary={BOUNDARY}")));
    assert!(sent.contains("name=\"model\"\r\n\r\nwhisper-1\r\n"));
    assert!(sent.contains("name=\"response_format\"\r\n\r\nsrt\r\n"));
    assert!(sent.contains("filename=\"speech.wav\"\r\nContent-Type: audio/wav\r\n\r\nRIFF-speech-bytes\r\n"));
}

#[test]
fn reports_provider_errors_and_empty_results() {
    let rejected = serve(Protocol::OpenAiCompatible, "401 Unauthorized", "application/json", "{}", false);
    assert_eq!(run(&rejected.endpoint, "whisper-1", WAV).unwrap_err(), "Der API-Key ist ungültig.");
    let missing = serve(Protocol::OpenAiCompatible, "404 Not Found", "application/json", "{\"error\":{\"message\":\"no such route\"}}", false);
    assert_eq!(run(&missing.endpoint, "whisper-1", WAV).unwrap_err(), "Test: no such route");
    let silent = serve(Protocol::OpenAiCompatible, "200 OK", "text/plain", "\n", false);
    assert_eq!(run(&silent.endpoint, "whisper-1", WAV).unwrap_err(), "Keine Sprache erkannt.");
}

#[test]
fn refuses_before_sending_when_the_request_cannot_work() {
    let anthropic = Endpoint { label: "Anthropic".into(), base_url: "http://127.0.0.1:9".into(), key: None, protocol: Protocol::Anthropic };
    assert_eq!(run(&anthropic, "whisper-1", WAV).unwrap_err(), NO_TRANSCRIPTION);
    let local = Endpoint { label: "Lokal".into(), base_url: "http://127.0.0.1:9".into(), key: None, protocol: Protocol::OpenAiCompatible };
    assert_eq!(run(&local, "", WAV).unwrap_err(), "Gültigen Modellnamen angeben.");
    assert_eq!(run(&local, "whisper\n1", WAV).unwrap_err(), "Gültigen Modellnamen angeben.");
    assert!(run(&local, "whisper-1", &vec![0; MAX_UPLOAD_BYTES + 1]).unwrap_err().contains("25 MB"));
}
