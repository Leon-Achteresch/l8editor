//! Keep a user-requested render eligible to run when its window is occluded.

#[cfg(target_os = "macos")]
use objc2::{rc::Retained, runtime::ProtocolObject};
#[cfg(target_os = "macos")]
use objc2_foundation::{NSActivityOptions, NSObjectProtocol, NSProcessInfo, NSString};

pub fn configure_worker() {
    #[cfg(target_os = "macos")]
    objc2_foundation::NSThread::currentThread()
        .setQualityOfService(objc2_foundation::NSQualityOfService::UserInitiated);
    #[cfg(windows)]
    {
        use windows::Win32::System::Threading::{GetCurrentThread, SetThreadPriority, THREAD_PRIORITY_BELOW_NORMAL};
        if let Err(error) = unsafe { SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL) } {
            eprintln!("Priorität der Vorschau-Worker konnte nicht gesetzt werden: {error}");
        }
    }
}

pub struct PreviewActivity {
    #[cfg(target_os = "macos")]
    process: Retained<NSProcessInfo>,
    #[cfg(target_os = "macos")]
    token: Retained<ProtocolObject<dyn NSObjectProtocol>>,
}

impl PreviewActivity {
    pub fn begin() -> Self {
        #[cfg(target_os = "macos")]
        {
            let process = NSProcessInfo::processInfo();
            let token = process.beginActivityWithOptions_reason(
                NSActivityOptions::UserInitiatedAllowingIdleSystemSleep,
                &NSString::from_str("Preparing preview"),
            );
            Self { process, token }
        }
        #[cfg(not(target_os = "macos"))]
        Self {}
    }
}

impl Drop for PreviewActivity {
    fn drop(&mut self) {
        #[cfg(target_os = "macos")]
        // SAFETY: this token was returned by beginActivity for this process and
        // is ended exactly once, including cancellation and error unwinding.
        unsafe {
            self.process.endActivity(&self.token)
        }
    }
}
