use super::backup::{Backup, before_session};
use super::code::Invite;
use super::guest::{Guest, Phase};
use super::host::{self, Host};
use super::protocol::{End, HOST_ID, Participant, Presence, Role};
use super::{Notice, Report, locked};
use crate::agent_tools;
use crate::l8engine::Engine;
use serde::Serialize;
use std::net::Ipv4Addr;
use std::sync::{Arc, Mutex, MutexGuard, TryLockError};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

const STATUS_EVENT: &str = "collab:status";
const SEEN_EVENT: &str = "collab:seen";
const FAREWELL: Duration = Duration::from_millis(400);
const BUSY: &str = "Es läuft schon eine gemeinsame Sitzung.";
const NO_NETWORK: &str = "Dieser Rechner ist mit keinem Netzwerk verbunden.";
const MEDIA_FOLDER: &str = "l8editor/Gemeinsam bearbeitet";
const UNNAMED: &str = "Unbenanntes Projekt";

#[derive(Clone)]
enum Part {
    Host(Arc<Host>),
    Guest(Arc<Guest>),
}

#[derive(Default)]
pub struct Collab {
    part: Mutex<Option<Part>>,
    backup: Mutex<Option<Backup>>,
    entering: Mutex<()>,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    role: Option<&'static str>,
    phase: Option<&'static str>,
    ended: Option<End>,
    you: u32,
    may_edit: bool,
    participants: Vec<Participant>,
    project: Option<String>,
    code: Option<String>,
    code_seconds: Option<u64>,
    address: Option<String>,
    media: Option<f64>,
    media_problem: Option<String>,
    backup: Option<Backup>,
}

#[derive(Debug, Serialize)]
pub struct Network {
    name: String,
    address: Ipv4Addr,
}

impl Collab {
    fn part(&self) -> Option<Part> {
        locked(&self.part).clone()
    }

    fn enter(&self) -> Result<MutexGuard<'_, ()>, String> {
        let entering = match self.entering.try_lock() {
            Err(TryLockError::WouldBlock) => return Err(BUSY.into()),
            Err(TryLockError::Poisoned(poisoned)) => poisoned.into_inner(),
            Ok(entering) => entering,
        };
        self.free()?;
        Ok(entering)
    }

    fn status(&self) -> Status {
        match self.part() {
            None => Status::default(),
            Some(Part::Host(host)) => {
                let invitation = host.invitation();
                let (packing, media_problem) = host.media();
                Status {
                    role: Some("host"),
                    phase: Some(if host.ended().is_some() { "ended" } else { "active" }),
                    ended: host.ended(),
                    you: HOST_ID,
                    may_edit: true,
                    participants: host.people(),
                    project: None,
                    code: invitation.as_ref().map(|(invite, _)| invite.text()),
                    code_seconds: invitation.map(|(_, left)| left.as_secs()),
                    address: Some(host.address.to_string()),
                    media: packing.then_some(0.0),
                    media_problem,
                    backup: locked(&self.backup).clone().filter(|_| host.ended().is_some() && host.edited_by_guests()),
                }
            }
            Some(Part::Guest(guest)) => {
                let (you, participants) = guest.people();
                let phase = guest.phase();
                let (progress, unpacking, media_problem) = guest.media();
                let share = progress.map(|(done, total)| done as f64 / total.max(1) as f64);
                Status {
                    role: Some("guest"),
                    phase: Some(match phase {
                        Phase::Active => "active",
                        Phase::Reconnecting => "reconnecting",
                        Phase::Ended(_) => "ended",
                    }),
                    ended: match phase {
                        Phase::Ended(end) => Some(end),
                        _ => None,
                    },
                    you,
                    may_edit: guest.may_edit(),
                    participants,
                    project: Some(guest.project.clone()),
                    media: share.or(unpacking.then_some(1.0)),
                    media_problem,
                    ..Default::default()
                }
            }
        }
    }

    fn free(&self) -> Result<(), String> {
        let busy = match self.part() {
            Some(Part::Host(host)) => host.ended().is_none(),
            Some(Part::Guest(guest)) => !matches!(guest.phase(), Phase::Ended(_)),
            None => false,
        };
        if busy { Err(BUSY.into()) } else { Ok(()) }
    }

    fn hosting(&self) -> Result<Arc<Host>, String> {
        match self.part() {
            Some(Part::Host(host)) if host.ended().is_none() => Ok(host),
            _ => Err("Diese Sitzung hast du nicht gestartet.".into()),
        }
    }

    pub fn stop(&self) {
        match self.part() {
            Some(Part::Host(host)) if host.ended().is_none() => host.end(End::Stopped),
            Some(Part::Guest(guest)) if !matches!(guest.phase(), Phase::Ended(_)) => guest.leave(),
            _ => return,
        }
        std::thread::sleep(FAREWELL);
    }
}

fn reporter(app: &AppHandle) -> Report {
    let app = app.clone();
    Arc::new(move |notice| {
        let sent = match notice {
            Notice::Status => app.emit(STATUS_EVENT, ()),
            Notice::Seen(seen) => app.emit(SEEN_EVENT, seen),
            Notice::Changed => agent_tools::notify_changed(&app),
        };
        if let Err(error) = sent {
            eprintln!("Gemeinsame Sitzung konnte nicht gemeldet werden: {error}");
        }
    })
}

async fn aside<T: Send + 'static>(work: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work).await.map_err(|error| format!("Die gemeinsame Sitzung wurde unterbrochen: {error}"))?
}

fn networks() -> Vec<Network> {
    let found = if_addrs::get_if_addrs().unwrap_or_default();
    let mut networks: Vec<Network> = found
        .into_iter()
        .filter_map(|card| match card.ip() {
            std::net::IpAddr::V4(address) if !address.is_loopback() && !address.is_link_local() => Some(Network { name: card.name, address }),
            _ => None,
        })
        .collect();
    networks.sort_by_key(|network| (rank(network), network.address));
    networks
}

fn rank(network: &Network) -> u8 {
    let name = network.name.to_lowercase();
    let virtual_card =
        ["vethernet", "docker", "virtualbox", "vmware", "wsl", "br-", "veth", "utun", "tun", "tap", "bridge"].iter().any(|mark| name.contains(mark));
    match (virtual_card, network.address.is_private()) {
        (false, true) => 0,
        (false, false) => 1,
        _ => 2,
    }
}

#[tauri::command]
pub fn collab_networks() -> Vec<Network> {
    networks()
}

#[tauri::command]
pub fn collab_status(collab: State<'_, Collab>) -> Status {
    collab.status()
}

#[tauri::command]
pub async fn collab_start(app: AppHandle, name: String, address: Option<Ipv4Addr>) -> Result<(), String> {
    aside(move || {
        let collab = app.state::<Collab>();
        let _entering = collab.enter()?;
        let known = networks();
        let address = match address {
            Some(address) => known.iter().find(|network| network.address == address),
            None => known.first(),
        };
        let listener = host::listen(address.ok_or(NO_NETWORK)?.address)?;
        let engine = app.state::<Engine>().inner().clone();
        let path = engine.with(|backend| backend.session().and_then(|session| session.path.clone()))?.recv().ok().flatten();
        let stem = path.as_deref().and_then(|path| std::path::Path::new(path).file_stem()).map(|stem| stem.to_string_lossy().into_owned());
        let version = app.package_info().version.to_string();
        let backup = before_session(&engine)?;
        let host = Host::start(engine, listener, version, &name, stem.unwrap_or_else(|| UNNAMED.into()), reporter(&app))?;
        *locked(&collab.backup) = Some(backup);
        *locked(&collab.part) = Some(Part::Host(host));
        (reporter(&app))(Notice::Status);
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn collab_join(app: AppHandle, name: String, code: String) -> Result<(), String> {
    aside(move || {
        let collab = app.state::<Collab>();
        let _entering = collab.enter()?;
        let invite = Invite::parse(&code)?;
        let engine = app.state::<Engine>().inner().clone();
        let documents = app.path().document_dir().or_else(|_| app.path().app_local_data_dir()).map_err(|error| error.to_string())?;
        let media = documents.join(MEDIA_FOLDER);
        let guest = Guest::join(engine, invite, app.package_info().version.to_string(), &name, media, reporter(&app))?;
        *locked(&collab.part) = Some(Part::Guest(guest));
        (reporter(&app))(Notice::Status);
        Ok(())
    })
    .await
}

#[tauri::command]
pub fn collab_invite(collab: State<'_, Collab>) -> Result<(), String> {
    collab.hosting()?.invite()
}

#[tauri::command]
pub fn collab_role(collab: State<'_, Collab>, id: u32, role: Role) -> Result<(), String> {
    collab.hosting()?.set_role(id, role);
    Ok(())
}

#[tauri::command]
pub async fn collab_remove(app: AppHandle, id: u32) -> Result<(), String> {
    aside(move || {
        app.state::<Collab>().hosting()?.remove(id);
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn collab_take_back(app: AppHandle, id: u32) -> Result<bool, String> {
    aside(move || {
        let host = app.state::<Collab>().hosting()?;
        let name = host.people().into_iter().find(|person| person.id == id).map(|person| person.name).unwrap_or_default();
        host.take_back(id, &name)
    })
    .await
}

#[tauri::command]
pub fn collab_leave(collab: State<'_, Collab>) {
    match collab.part() {
        Some(Part::Host(host)) => host.end(End::Stopped),
        Some(Part::Guest(guest)) => guest.leave(),
        None => {}
    }
}

#[tauri::command]
pub fn collab_close(app: AppHandle, collab: State<'_, Collab>) -> Result<(), String> {
    collab.free()?;
    *locked(&collab.part) = None;
    *locked(&collab.backup) = None;
    app.emit(STATUS_EVENT, ()).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn collab_show(collab: State<'_, Collab>, presence: Option<Presence>) {
    let presence = presence.and_then(Presence::checked);
    match collab.part() {
        Some(Part::Host(host)) => host.show(presence),
        Some(Part::Guest(guest)) => guest.show(presence),
        None => {}
    }
}
