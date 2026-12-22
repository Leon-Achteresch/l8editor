#[cfg(windows)]
mod windows {
    use l8engine_engine::sysinfo::SysMemory;
    use std::os::windows::ffi::OsStrExt;
    use std::path::Path;

    #[repr(C)]
    #[derive(Default)]
    struct MemoryStatus {
        length: u32,
        load: u32,
        total: u64,
        available: u64,
        page_total: u64,
        page_available: u64,
        virtual_total: u64,
        virtual_available: u64,
        extended_available: u64,
    }

    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GlobalMemoryStatusEx(status: *mut MemoryStatus) -> i32;
        fn GetDiskFreeSpaceExW(folder: *const u16, available: *mut u64, total: *mut u64, free: *mut u64) -> i32;
    }

    pub fn memory() -> Option<SysMemory> {
        let mut status = MemoryStatus { length: size_of::<MemoryStatus>() as u32, ..Default::default() };
        let read = unsafe { GlobalMemoryStatusEx(&mut status) } != 0;
        read.then_some(SysMemory { total: status.total, available: status.available })
    }

    pub fn disk_space(folder: &Path) -> Option<(u64, u64)> {
        let wide: Vec<u16> = folder.as_os_str().encode_wide().chain(Some(0)).collect();
        let (mut available, mut total, mut free) = (0, 0, 0);
        let read = unsafe { GetDiskFreeSpaceExW(wide.as_ptr(), &mut available, &mut total, &mut free) } != 0;
        read.then_some((total, available))
    }
}

pub fn install() {
    #[cfg(windows)]
    l8engine_engine::sysinfo::use_native(l8engine_engine::sysinfo::Native {
        memory: windows::memory,
        disk_space: windows::disk_space,
    });
}

#[cfg(all(test, windows))]
mod tests {
    #[test]
    fn reads_memory_and_disk_space_without_starting_a_program() {
        let memory = super::windows::memory().unwrap();
        assert!(memory.total > 0 && memory.available <= memory.total);
        let (total, available) = super::windows::disk_space(&std::env::temp_dir()).unwrap();
        assert!(total > 0 && available <= total);
        assert!(super::windows::disk_space(std::path::Path::new("?:\\missing")).is_none());
    }
}
