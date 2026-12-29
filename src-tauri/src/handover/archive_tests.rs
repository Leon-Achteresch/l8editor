use super::archive::{Archive, Fault, Writer};
use std::io::{Cursor, Read};

fn archive(entries: &[(&str, &[u8])]) -> Vec<u8> {
    let mut writer = Writer::new(Cursor::new(vec![]));
    for (name, data) in entries {
        writer.add(name, data.len() as u64, &mut &**data, &mut |_| true).unwrap();
    }
    writer.finish().unwrap().into_inner()
}

fn open(data: Vec<u8>) -> Option<Archive<Cursor<Vec<u8>>>> {
    Archive::open(Cursor::new(data))
}

#[test]
fn files_read_back_exactly_with_a_standard_crc_and_sha256() {
    let large: Vec<u8> = (0..3_000_001u32).map(|index| (index.wrapping_mul(2_654_435_761) >> 24) as u8).collect();
    let data = archive(&[("Größe/ä.bin", b"123456789"), ("leer", b""), ("groß", &large)]);
    assert_eq!(data[14..18], 0xCBF4_3926u32.to_le_bytes());
    let mut archive = open(data).unwrap();
    assert_eq!(archive.names().collect::<Vec<_>>(), ["Größe/ä.bin", "groß", "leer"]);
    let (text, sha256) = archive.read("Größe/ä.bin", 9).unwrap();
    assert_eq!(text, b"123456789");
    assert_eq!(sha256, "15e2b0d3c33891ebb0f1ef609ec419420c20e320ce94c65fbc8c3312448eb225");
    assert_eq!(archive.read("groß", u64::MAX).unwrap().0, large);
    assert_eq!(archive.read("leer", 0).unwrap().0, b"");
    assert!(matches!(archive.read("groß", 10), Err(Fault::Damaged)), "over the limit");
    assert!(matches!(archive.read("fehlt", 10), Err(Fault::Damaged)));
}

#[test]
fn any_changed_or_missing_byte_is_noticed() {
    let data = archive(&[("a", b"first file"), ("b", b"second")]);
    for position in 0..data.len() {
        let mut changed = data.clone();
        changed[position] ^= 0x40;
        let intact = open(changed).is_some_and(|mut archive| archive.read("a", 100).is_ok() && archive.read("b", 100).is_ok());
        assert!(!intact, "byte {position}");
    }
    for length in 0..data.len() {
        assert!(open(data[..length].to_vec()).is_none(), "cut to {length}");
    }
    assert!(open([data.clone(), vec![0]].concat()).is_none(), "extra bytes at the end");
    assert!(open([vec![0], data].concat()).is_none(), "extra bytes at the start");
}

#[test]
fn repeated_names_are_refused() {
    assert!(open(archive(&[("a", b"1"), ("a", b"2")])).is_none());
}

#[test]
fn sizes_beyond_the_file_and_huge_counts_are_refused_without_allocating() {
    let data = archive(&[("a", b"first file")]);
    let end = data.len() - 98;
    for (position, value) in [(end + 24, u64::MAX), (end + 32, u64::MAX), (end + 40, u64::MAX), (end + 48, u64::MAX), (end + 40, 1 << 40)] {
        let mut changed = data.clone();
        changed[position..position + 8].copy_from_slice(&value.to_le_bytes());
        assert!(open(changed).is_none(), "{position}");
    }
    let mut bomb = data.clone();
    let sizes = end - 24;
    bomb[sizes..sizes + 8].copy_from_slice(&(1u64 << 50).to_le_bytes());
    bomb[sizes + 8..sizes + 16].copy_from_slice(&(1u64 << 50).to_le_bytes());
    assert!(open(bomb).is_none(), "a petabyte claimed by a tiny file");
}

#[test]
fn compressed_entries_are_not_supported_so_nothing_can_expand() {
    let mut data = archive(&[("a", b"first file")]);
    let directory = 30 + 1 + 20 + 10;
    data[8] = 8;
    data[directory + 10] = 8;
    assert!(open(data).is_none());
}

struct Endless;

impl Read for Endless {
    fn read(&mut self, buffer: &mut [u8]) -> std::io::Result<usize> {
        buffer.fill(7);
        Ok(buffer.len())
    }
}

#[test]
fn copying_stops_when_cancelled_and_notices_short_sources() {
    let mut writer = Writer::new(Cursor::new(vec![]));
    let mut seen = 0;
    let stopped = writer.add("a", u64::MAX, &mut Endless, &mut |bytes| {
        seen += bytes;
        seen < 5_000_000
    });
    assert!(matches!(stopped, Err(Fault::Cancelled)));
    let mut writer = Writer::new(Cursor::new(vec![]));
    assert!(matches!(writer.add("a", 10, &mut &b"short"[..], &mut |_| true), Err(Fault::Changed)));
}
