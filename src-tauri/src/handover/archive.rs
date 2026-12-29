use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::io::{self, Read, Seek, SeekFrom, Write};

const LOCAL_SIGNATURE: u32 = 0x0403_4b50;
const CENTRAL_SIGNATURE: u32 = 0x0201_4b50;
const END64_SIGNATURE: u32 = 0x0606_4b50;
const LOCATOR_SIGNATURE: u32 = 0x0706_4b50;
const END_SIGNATURE: u32 = 0x0605_4b50;
const ZIP64_VERSION: u16 = 45;
const UTF8_NAMES: u16 = 0x0800;
const STORED: u16 = 0;
const FIRST_DATE: u16 = 0x21;
const ZIP64_FIELD: u16 = 1;
const IN_ZIP64: u32 = u32::MAX;
const END64_REMAINING: u64 = 44;
const CRC_POSITION: u64 = 14;
const CENTRAL_FIXED: usize = 46;
const END_BYTES: u64 = 98;
pub const MAX_ENTRIES: u64 = 250_000;
const MAX_DIRECTORY_BYTES: u64 = 64 << 20;
const BUFFER_BYTES: usize = 1 << 20;

#[derive(Debug)]
pub enum Fault {
    Cancelled,
    Read(io::Error),
    Write(io::Error),
    Changed,
    Damaged,
}

struct Entry {
    crc: u32,
    size: u64,
    offset: u64,
}

struct Copied {
    crc: u32,
    sha256: String,
}

const fn crc_tables() -> [[u32; 256]; 8] {
    let mut tables = [[0; 256]; 8];
    let mut byte = 0;
    while byte < 256 {
        let mut value = byte as u32;
        let mut bit = 0;
        while bit < 8 {
            value = if value & 1 == 1 { (value >> 1) ^ 0xEDB8_8320 } else { value >> 1 };
            bit += 1;
        }
        tables[0][byte] = value;
        byte += 1;
    }
    let mut table = 1;
    while table < 8 {
        let mut byte = 0;
        while byte < 256 {
            let previous = tables[table - 1][byte];
            tables[table][byte] = (previous >> 8) ^ tables[0][(previous & 0xFF) as usize];
            byte += 1;
        }
        table += 1;
    }
    tables
}

static CRC_TABLES: [[u32; 256]; 8] = crc_tables();

fn crc32(mut crc: u32, data: &[u8]) -> u32 {
    crc = !crc;
    let (blocks, rest) = data.as_chunks::<8>();
    for block in blocks {
        let mixed = (u64::from_le_bytes(*block) ^ u64::from(crc)).to_le_bytes();
        crc = (0..8).fold(0, |sum, index| sum ^ CRC_TABLES[7 - index][usize::from(mixed[index])]);
    }
    for byte in rest {
        crc = (crc >> 8) ^ CRC_TABLES[0][usize::from(crc as u8 ^ byte)];
    }
    !crc
}

fn copy(input: &mut dyn Read, size: u64, output: &mut dyn Write, step: &mut dyn FnMut(u64) -> bool) -> Result<Copied, Fault> {
    if !step(0) {
        return Err(Fault::Cancelled);
    }
    let mut buffer = vec![0; usize::try_from(size).unwrap_or(usize::MAX).min(BUFFER_BYTES)];
    let mut hash = Sha256::new();
    let mut crc = 0;
    let mut left = size;
    while left > 0 {
        let wanted = usize::try_from(left).unwrap_or(usize::MAX).min(buffer.len());
        let read = match input.read(&mut buffer[..wanted]) {
            Ok(0) => return Err(Fault::Changed),
            Ok(read) => read,
            Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
            Err(error) => return Err(Fault::Read(error)),
        };
        let data = &buffer[..read];
        hash.update(data);
        crc = crc32(crc, data);
        output.write_all(data).map_err(Fault::Write)?;
        left -= read as u64;
        if !step(read as u64) {
            return Err(Fault::Cancelled);
        }
    }
    Ok(Copied { crc, sha256: format!("{:x}", hash.finalize()) })
}

fn put16(out: &mut Vec<u8>, value: u16) {
    out.extend_from_slice(&value.to_le_bytes());
}

fn put32(out: &mut Vec<u8>, value: u32) {
    out.extend_from_slice(&value.to_le_bytes());
}

fn put64(out: &mut Vec<u8>, value: u64) {
    out.extend_from_slice(&value.to_le_bytes());
}

fn put_description(out: &mut Vec<u8>, name: &str, crc: u32, extra: u16) {
    put16(out, ZIP64_VERSION);
    put16(out, UTF8_NAMES);
    put16(out, STORED);
    put16(out, 0);
    put16(out, FIRST_DATE);
    put32(out, crc);
    put32(out, IN_ZIP64);
    put32(out, IN_ZIP64);
    put16(out, name.len() as u16);
    put16(out, extra);
}

fn local_header(name: &str, crc: u32, size: u64) -> Vec<u8> {
    let mut out = Vec::with_capacity(50 + name.len());
    put32(&mut out, LOCAL_SIGNATURE);
    put_description(&mut out, name, crc, 20);
    out.extend_from_slice(name.as_bytes());
    put16(&mut out, ZIP64_FIELD);
    put16(&mut out, 16);
    put64(&mut out, size);
    put64(&mut out, size);
    out
}

fn central_header(name: &str, entry: &Entry) -> Vec<u8> {
    let mut out = Vec::with_capacity(CENTRAL_FIXED + 28 + name.len());
    put32(&mut out, CENTRAL_SIGNATURE);
    put16(&mut out, ZIP64_VERSION);
    put_description(&mut out, name, entry.crc, 28);
    put16(&mut out, 0);
    put16(&mut out, 0);
    put16(&mut out, 0);
    put32(&mut out, 0);
    put32(&mut out, IN_ZIP64);
    out.extend_from_slice(name.as_bytes());
    put16(&mut out, ZIP64_FIELD);
    put16(&mut out, 24);
    put64(&mut out, entry.size);
    put64(&mut out, entry.size);
    put64(&mut out, entry.offset);
    out
}

fn end_records(count: u64, directory_size: u64, directory_offset: u64) -> Vec<u8> {
    let mut out = Vec::with_capacity(END_BYTES as usize);
    put32(&mut out, END64_SIGNATURE);
    put64(&mut out, END64_REMAINING);
    put16(&mut out, ZIP64_VERSION);
    put16(&mut out, ZIP64_VERSION);
    put32(&mut out, 0);
    put32(&mut out, 0);
    put64(&mut out, count);
    put64(&mut out, count);
    put64(&mut out, directory_size);
    put64(&mut out, directory_offset);
    put32(&mut out, LOCATOR_SIGNATURE);
    put32(&mut out, 0);
    put64(&mut out, directory_offset.saturating_add(directory_size));
    put32(&mut out, 1);
    put32(&mut out, END_SIGNATURE);
    put16(&mut out, 0);
    put16(&mut out, 0);
    put16(&mut out, u16::MAX);
    put16(&mut out, u16::MAX);
    put32(&mut out, IN_ZIP64);
    put32(&mut out, IN_ZIP64);
    put16(&mut out, 0);
    out
}

pub struct Writer<W> {
    output: W,
    offset: u64,
    entries: Vec<(String, Entry)>,
}

impl<W: Write + Seek> Writer<W> {
    pub fn new(output: W) -> Self {
        Self { output, offset: 0, entries: vec![] }
    }

    pub fn add(&mut self, name: &str, size: u64, input: &mut dyn Read, step: &mut dyn FnMut(u64) -> bool) -> Result<String, Fault> {
        let header = local_header(name, 0, size);
        self.output.write_all(&header).map_err(Fault::Write)?;
        let copied = copy(input, size, &mut self.output, step)?;
        let offset = self.offset;
        self.offset += header.len() as u64 + size;
        self.patch_crc(offset, copied.crc).map_err(Fault::Write)?;
        self.entries.push((name.to_string(), Entry { crc: copied.crc, size, offset }));
        Ok(copied.sha256)
    }

    fn patch_crc(&mut self, offset: u64, crc: u32) -> io::Result<()> {
        self.output.seek(SeekFrom::Start(offset + CRC_POSITION))?;
        self.output.write_all(&crc.to_le_bytes())?;
        self.output.seek(SeekFrom::Start(self.offset)).map(|_| ())
    }

    pub fn finish(mut self) -> io::Result<W> {
        let directory: Vec<u8> = self.entries.iter().flat_map(|(name, entry)| central_header(name, entry)).collect();
        self.output.write_all(&directory)?;
        self.output.write_all(&end_records(self.entries.len() as u64, directory.len() as u64, self.offset))?;
        self.output.flush()?;
        Ok(self.output)
    }
}

fn u16_at(data: &[u8], at: usize) -> Option<u16> {
    data.get(at..at + 2)?.try_into().ok().map(u16::from_le_bytes)
}

fn u32_at(data: &[u8], at: usize) -> Option<u32> {
    data.get(at..at + 4)?.try_into().ok().map(u32::from_le_bytes)
}

fn u64_at(data: &[u8], at: usize) -> Option<u64> {
    data.get(at..at + 8)?.try_into().ok().map(u64::from_le_bytes)
}

fn read_exactly(input: &mut (impl Read + Seek), offset: u64, size: u64) -> Option<Vec<u8>> {
    input.seek(SeekFrom::Start(offset)).ok()?;
    let mut data = vec![0; usize::try_from(size).ok()?];
    input.read_exact(&mut data).ok()?;
    Some(data)
}

fn parse_entry(directory: &[u8]) -> Option<(String, Entry, usize)> {
    let name_end = CENTRAL_FIXED + usize::from(u16_at(directory, 28)?);
    let name = std::str::from_utf8(directory.get(CENTRAL_FIXED..name_end)?).ok()?.to_string();
    let entry = Entry { crc: u32_at(directory, 16)?, size: u64_at(directory, name_end + 4)?, offset: u64_at(directory, name_end + 20)? };
    let expected = central_header(&name, &entry);
    directory.starts_with(&expected).then_some((name, entry, expected.len()))
}

pub struct Archive<R> {
    input: R,
    entries: BTreeMap<String, Entry>,
}

impl<R: Read + Seek> Archive<R> {
    pub fn open(mut input: R) -> Option<Self> {
        let length = input.seek(SeekFrom::End(0)).ok()?;
        let end = length.checked_sub(END_BYTES)?;
        let records = read_exactly(&mut input, end, END_BYTES)?;
        let (count, size, offset) = (u64_at(&records, 24)?, u64_at(&records, 40)?, u64_at(&records, 48)?);
        let plausible = count <= MAX_ENTRIES && size <= MAX_DIRECTORY_BYTES && offset.checked_add(size) == Some(end);
        if !plausible || records != end_records(count, size, offset) {
            return None;
        }
        let directory = read_exactly(&mut input, offset, size)?;
        let entries = Self::entries(&directory, count, offset)?;
        Some(Self { input, entries })
    }

    fn entries(directory: &[u8], count: u64, data_end: u64) -> Option<BTreeMap<String, Entry>> {
        let mut entries = BTreeMap::new();
        let mut position = 0;
        let mut expected_offset = 0u64;
        for _ in 0..count {
            let (name, entry, length) = parse_entry(directory.get(position..)?)?;
            if entry.offset != expected_offset {
                return None;
            }
            expected_offset = entry.offset.checked_add(local_header(&name, 0, 0).len() as u64)?.checked_add(entry.size)?;
            position += length;
            if entries.insert(name, entry).is_some() {
                return None;
            }
        }
        (position == directory.len() && expected_offset == data_end).then_some(entries)
    }

    pub fn names(&self) -> impl Iterator<Item = &str> {
        self.entries.keys().map(String::as_str)
    }

    pub fn size(&self, name: &str) -> Option<u64> {
        self.entries.get(name).map(|entry| entry.size)
    }

    pub fn extract(&mut self, name: &str, output: &mut dyn Write, step: &mut dyn FnMut(u64) -> bool) -> Result<String, Fault> {
        let entry = self.entries.get(name).ok_or(Fault::Damaged)?;
        let header = local_header(name, entry.crc, entry.size);
        if read_exactly(&mut self.input, entry.offset, header.len() as u64).as_ref() != Some(&header) {
            return Err(Fault::Damaged);
        }
        let copied = copy(&mut self.input, entry.size, output, step)?;
        if copied.crc == entry.crc { Ok(copied.sha256) } else { Err(Fault::Damaged) }
    }

    pub fn read(&mut self, name: &str, limit: u64) -> Result<(Vec<u8>, String), Fault> {
        if self.size(name).is_none_or(|size| size > limit) {
            return Err(Fault::Damaged);
        }
        let mut data = vec![];
        let sha256 = self.extract(name, &mut data, &mut |_| true)?;
        Ok((data, sha256))
    }
}
