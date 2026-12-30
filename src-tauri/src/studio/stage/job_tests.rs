use super::*;
use crate::studio::stage::front::{Front, deliver, painted, title};
use crate::studio::stage::protocol::{address, answer, policy};
use serde_json::json;
use tauri::http::{Request, Response, StatusCode};

const CODE: &str = "export default async function scene() {}";

fn get(stage: &Stage, path: &str) -> Response<Vec<u8>> {
    answer(stage, &Request::builder().uri(path).body(Vec::new()).unwrap())
}

fn head<'a>(response: &'a Response<Vec<u8>>, name: &str) -> &'a str {
    response.headers().get(name).unwrap().to_str().unwrap()
}

fn preview(front: &Front, more: Value) -> Result<String, String> {
    let mut input = json!({"code": CODE, "duration": 1, "count": 2});
    input.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
    front.scene("preview", input)
}

#[test]
fn only_the_awaited_picture_in_the_right_size_is_taken() {
    let front = Front::new();
    front.plays(|job, spec| async move {
        let size = (spec.width, spec.height);
        let picture = painted(&spec, 0, size);
        assert!(job.frame(7, size, &picture).await.unwrap_err().contains("nicht an der Reihe"));
        assert!(job.frame(0, size, &picture[1..]).await.unwrap_err().contains("falsche Größe"));
        let twice = [picture.clone(), picture.clone()].concat();
        assert!(job.frame(0, size, &twice).await.is_err());
        assert!(job.frame(0, (spec.width * 2, spec.height * 2), &twice.repeat(2)).await.is_err());
        assert!(job.frame(0, (spec.width / 2, spec.height), &picture[..picture.len() / 2]).await.is_err());
        assert!(job.layout(99, vec![]).is_err() && job.layout(0, vec![title("a"); 500]).is_ok());
        assert!(job.sound(&[0; 7]).is_err() && job.sound(&[]).is_err() && job.sound(&vec![0; 48_000 * 8 * 12]).is_err());
        deliver(job.clone(), spec.clone()).await;
        assert!(job.frame(0, size, &picture).await.is_err() || !job.frame(0, size, &picture).await.unwrap());
    });
    preview(&front, json!({})).unwrap();
    let stage = &front.lab.studio.stage;
    assert_eq!(stage.job(&front.last_job().id).err().unwrap(), GONE);
    assert_eq!(stage.job("../x").err().unwrap(), GONE);
}

#[test]
fn a_frame_waits_until_the_one_before_is_taken() {
    let (parcels, mut incoming) = mpsc::channel(1);
    let (ended, _outcome) = oneshot::channel();
    let spec: StageJob = StageJob { id: "a".into(), kind: JobKind::Render, code: String::new(), width: 16, height: 16, fps: 10.0, duration: 1.0, transparent: false, samples: 1, indexes: None, media: vec![], fonts: vec![], camera: None };
    let job = Arc::new(Job::new(spec, Assets::default(), parcels, ended));
    let pixels = vec![0; 16 * 16 * 4];
    tauri::async_runtime::block_on(async {
        let waiting = tokio::time::timeout(Duration::from_millis(100), job.frame(0, (16, 16), &pixels)).await;
        assert!(waiting.is_err(), "nobody took the picture yet");
        let Some(Parcel::Picture(picture, taken)) = incoming.recv().await else { panic!() };
        assert_eq!(picture.index, 0);
        drop(taken);
        let (sender, next) = (job.clone(), pixels.clone());
        let sent = tauri::async_runtime::spawn(async move { sender.frame(1, (16, 16), &next).await });
        let Some(Parcel::Picture(_, taken)) = incoming.recv().await else { panic!() };
        taken.send(()).unwrap();
        assert!(sent.await.unwrap().unwrap());
        job.stop();
        assert!(!job.frame(2, (16, 16), &pixels).await.unwrap(), "a stopped job refuses pictures");
    });
}

#[test]
fn the_start_page_allows_no_network_and_no_inline_script_but_its_own() {
    let stage = Stage::default();
    let first = get(&stage, "l8scene://localhost/");
    assert_eq!(get(&stage, "l8scene://localhost").body(), first.body());
    assert_eq!((first.status(), head(&first, "content-type")), (StatusCode::OK, "text/html; charset=utf-8"));
    let rules = head(&first, "content-security-policy");
    assert_eq!(rules, policy());
    let page = String::from_utf8(first.body().clone()).unwrap();
    let script = page.split("<script>").nth(1).unwrap().split("</script>").next().unwrap();
    let hash = l8engine_automation::base64::encode(&<sha2::Sha256 as sha2::Digest>::digest(script.as_bytes()));
    assert!(!page.contains("nonce") && !script.contains('\r'), "a scene could read a nonce and use it in a frame of its own");
    let own = if cfg!(windows) { "http://l8scene.localhost" } else { "l8scene:" };
    let directive = |name: &str| rules.split("; ").find_map(|rule| rule.strip_prefix(&format!("{name} "))).unwrap_or_else(|| panic!("{name}")).to_string();
    assert_eq!(directive("default-src"), "'none'");
    assert_eq!(directive("script-src"), format!("'sha256-{hash}' 'unsafe-eval'"));
    for name in ["connect-src", "img-src", "font-src", "media-src"] {
        assert_eq!(directive(name), format!("{own} data: blob:"), "{name}");
    }
    for name in ["worker-src", "frame-src", "object-src", "base-uri", "form-action"] {
        assert_eq!(directive(name), "'none'", "{name}");
    }
    assert_eq!(directive("sandbox"), "allow-scripts");
    assert!(!rules.contains("ipc") && !rules.contains("https:") && !rules.contains('*'));
}

#[test]
fn media_and_fonts_are_served_only_while_their_job_runs() {
    let front = Front::new();
    let clip = front.lab.video("Clip", 160, 90, 1.0);
    let drawing = front.lab.videos.path().join("Zeichen.svg");
    std::fs::write(&drawing, "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"40\" height=\"20\"><rect width=\"40\" height=\"20\"/></svg>").unwrap();
    let svg = front.lab.call("file.import", json!({"paths": [drawing]}))["items"][0].clone();
    let stage = front.lab.studio.stage.clone();
    let seen: Arc<Mutex<Vec<String>>> = Arc::default();
    let urls = seen.clone();
    front.plays(move |job, spec| {
        let (stage, urls) = (stage.clone(), urls.clone());
        async move {
            let work = spec.clone();
            tauri::async_runtime::spawn_blocking(move || {
                let [film, sign] = [&work.media[0], &work.media[1]];
                assert_eq!((film.name.as_str(), film.kind, film.width), ("film", crate::studio::stage::types::MediaKind::Video, 160));
                let frame = get(&stage, &format!("{}?t=0.5&w=80", film.url));
                assert_eq!((frame.status(), head(&frame, "access-control-allow-origin")), (StatusCode::OK, "*"));
                let picture = image::load_from_memory(frame.body()).unwrap();
                assert_eq!((picture.width(), picture.height()), (80, 45));
                let drawn = get(&stage, &sign.url);
                assert_eq!((head(&drawn, "content-type"), sign.width, sign.height), ("image/svg+xml", 40, 20));
                assert!(drawn.body().starts_with(b"<svg") && head(&drawn, "content-security-policy").starts_with("default-src 'none'"));
                assert!(get(&stage, &work.fonts[0].url).body().starts_with(&[0, 1, 0, 0]));
                let token = film.url.rsplit('/').nth(2).unwrap().to_string();
                for wrong in [
                    address(&token, "media", 9), address(&token, "geheim", 0), address(&work.id, "media", 0), address("0", "media", 0),
                    format!("{}/", film.url), format!("{}/../1", film.url), film.url.replace("/media/0", "/media/00"), film.url.replace("/media/0", "/media/+0"),
                    film.url.replace("/media/0", "/media/%2e%2e"), film.url.replace("/media/0", "//media/0"), film.url.replace("/media/0", "/media/C:/Windows/win.ini"),
                ] {
                    assert_eq!(get(&stage, &wrong).status(), StatusCode::NOT_FOUND, "{wrong}");
                }
                let post = Request::builder().method("POST").uri(film.url.as_str()).body(Vec::new()).unwrap();
                assert_eq!(answer(&stage, &post).status(), StatusCode::NOT_FOUND);
                urls.lock().unwrap().extend([film.url.clone(), sign.url.clone(), work.fonts[0].url.clone()]);
            }).await.unwrap();
            deliver(job, spec).await;
        }
    });
    preview(&front, json!({"media": {"film": clip, "zeichen": svg}})).unwrap();
    let urls = seen.lock().unwrap();
    assert_eq!(urls.len(), 3);
    for url in urls.iter() {
        assert_eq!(get(&front.lab.studio.stage, url).status(), StatusCode::NOT_FOUND, "{url}");
    }
}

#[test]
fn a_very_flat_scene_can_be_previewed() {
    for (width, height, shown) in [(1_920, 30, (960, 15)), (4_096, 16, (960, 4))] {
        let front = Front::new();
        front.plays(move |job, spec| async move {
            assert!(job.frame(0, shown, &painted(&spec, 0, shown)).await.unwrap());
            job.done(None, vec![]);
        });
        front.scene("preview", json!({"code": CODE, "duration": 1, "times": [0], "width": width, "height": height})).unwrap();
    }
}
