use std::os::windows::io::{FromRawHandle, OwnedHandle, RawHandle};
use std::sync::OnceLock;
use windows::Win32::Foundation::HANDLE;
use windows::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JobObjectExtendedLimitInformation, SetInformationJobObject,
};
use windows::core::Result;

static APP: OnceLock<Option<Leash>> = OnceLock::new();

pub struct Leash(OwnedHandle);

impl Leash {
    pub fn new() -> Result<Self> {
        let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        unsafe {
            let job = CreateJobObjectW(None, None)?;
            let leash = Self(OwnedHandle::from_raw_handle(job.0));
            SetInformationJobObject(job, JobObjectExtendedLimitInformation, (&raw const limits).cast(), size_of_val(&limits) as u32)?;
            Ok(leash)
        }
    }

    pub fn hold(&self, process: RawHandle) -> Result<()> {
        use std::os::windows::io::AsRawHandle;
        unsafe { AssignProcessToJobObject(HANDLE(self.0.as_raw_handle()), HANDLE(process)) }
    }
}

pub fn end_with_app(process: RawHandle) {
    let held = APP.get_or_init(|| Leash::new().ok()).as_ref().map(|leash| leash.hold(process));
    if !matches!(held, Some(Ok(()))) {
        eprintln!("Das KI-Programm läuft bei einem Absturz von l8editor kurz weiter.");
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::windows::io::AsRawHandle;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    #[test]
    fn a_program_and_what_it_started_end_with_the_leash() {
        let leash = Leash::new().unwrap();
        let mut child = Command::new("cmd").args(["/C", "ping -n 60 127.0.0.1"]).stdout(Stdio::null()).spawn().unwrap();
        leash.hold(child.as_raw_handle()).unwrap();
        std::thread::sleep(Duration::from_millis(300));
        assert!(child.try_wait().unwrap().is_none());
        drop(leash);
        let started = Instant::now();
        child.wait().unwrap();
        assert!(started.elapsed() < Duration::from_secs(10));
    }
}
