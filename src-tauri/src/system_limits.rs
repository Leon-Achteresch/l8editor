use l8engine_engine::sysinfo;
use std::path::Path;

#[cfg(windows)]
use native::{disk_space, memory};
#[cfg(not(windows))]
use sysinfo::{disk_space, memory};

#[cfg(windows)]
mod native {
    use l8engine_engine::sysinfo::SysMemory;
    use std::path::Path;
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    use windows::core::HSTRING;

    pub fn memory() -> Option<SysMemory> {
        let mut status = MEMORYSTATUSEX { dwLength: size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
        unsafe { GlobalMemoryStatusEx(&mut status) }.ok()?;
        Some(SysMemory { total: status.ullTotalPhys, available: status.ullAvailPhys })
    }

    pub fn disk_space(folder: &Path) -> Option<(u64, u64)> {
        let (mut available, mut total) = (0, 0);
        unsafe { GetDiskFreeSpaceExW(&HSTRING::from(folder), Some(&mut available), Some(&mut total), None) }.ok()?;
        Some((total, available))
    }
}

pub fn use_in_engine() {
    #[cfg(windows)]
    sysinfo::use_native(sysinfo::Native { memory, disk_space });
}

pub fn free_memory() -> Option<u64> {
    memory().map(|memory| memory.available)
}

pub fn free_disk(folder: &Path) -> Option<u64> {
    disk_space(folder).map(|(_, available)| available)
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn reads_memory_and_disk_space_without_starting_a_program() {
        let memory = memory().unwrap();
        assert!(memory.total > 0 && memory.available <= memory.total);
        let (total, available) = disk_space(&std::env::temp_dir()).unwrap();
        assert!(total > 0 && available <= total);
        assert!(free_disk(Path::new("?:\\missing")).is_none());
    }
}
