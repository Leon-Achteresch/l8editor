#[cfg(windows)]
pub fn free_memory() -> Option<u64> {
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut status = MEMORYSTATUSEX { dwLength: size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
    unsafe { GlobalMemoryStatusEx(&mut status) }.ok()?;
    Some(status.ullAvailPhys)
}

#[cfg(not(windows))]
pub fn free_memory() -> Option<u64> {
    l8engine_engine::sysinfo::memory().map(|memory| memory.available)
}

#[cfg(windows)]
pub fn free_disk(folder: &std::path::Path) -> Option<u64> {
    use windows::{Win32::Storage::FileSystem::GetDiskFreeSpaceExW, core::HSTRING};
    let mut free = 0;
    unsafe { GetDiskFreeSpaceExW(&HSTRING::from(folder), Some(&mut free), None, None) }.ok()?;
    Some(free)
}

#[cfg(not(windows))]
pub fn free_disk(folder: &std::path::Path) -> Option<u64> {
    l8engine_engine::sysinfo::disk_space(folder).map(|(_, available)| available)
}
