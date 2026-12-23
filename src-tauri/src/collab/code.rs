use sha2::{Digest, Sha256};
use std::net::{Ipv4Addr, SocketAddrV4};

const ALPHABET: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const LENGTH: usize = 16;
const GROUP: usize = 4;
const SYMBOL_BITS: u32 = 5;
const PORT_BITS: u32 = 3;
const SECRET_BITS: u32 = 40;
pub const FIRST_PORT: u16 = 38610;
pub const PORT_COUNT: u16 = 1 << PORT_BITS;
pub const SECRET_BYTES: usize = (SECRET_BITS / 8) as usize;
const MISTYPED: &str = "Der Einladungscode stimmt nicht. Bitte noch einmal prüfen.";

pub type Secret = [u8; SECRET_BYTES];

#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Invite {
    pub address: SocketAddrV4,
    pub secret: Secret,
}

impl Invite {
    pub fn new(address: SocketAddrV4) -> Result<Self, String> {
        let mut secret = [0; SECRET_BYTES];
        getrandom::fill(&mut secret).map_err(|_| "Zufallswerte nicht verfügbar")?;
        Ok(Self { address, secret })
    }

    pub fn text(&self) -> String {
        let port = u128::from(self.address.port().wrapping_sub(FIRST_PORT) % PORT_COUNT);
        let secret = self.secret.iter().fold(0u128, |bits, byte| (bits << 8) | u128::from(*byte));
        let body = (((u128::from(u32::from(*self.address.ip())) << PORT_BITS) | port) << SECRET_BITS) | secret;
        let bits = (body << SYMBOL_BITS) | u128::from(checksum(body));
        let symbols: Vec<u8> = (0..LENGTH as u32).rev().map(|place| ALPHABET[(bits >> (place * SYMBOL_BITS)) as usize & 31]).collect();
        symbols.chunks(GROUP).map(|group| String::from_utf8_lossy(group).into_owned()).collect::<Vec<_>>().join("-")
    }

    pub fn parse(text: &str) -> Result<Self, String> {
        let symbols: Vec<u8> = text.chars().filter(|letter| !letter.is_whitespace() && *letter != '-').map(symbol).collect::<Option<_>>().ok_or(MISTYPED)?;
        if symbols.len() != LENGTH {
            return Err(MISTYPED.into());
        }
        let bits = symbols.iter().fold(0u128, |bits, symbol| (bits << SYMBOL_BITS) | u128::from(*symbol));
        let body = bits >> SYMBOL_BITS;
        if u128::from(checksum(body)) != bits & 31 {
            return Err(MISTYPED.into());
        }
        let port = FIRST_PORT + ((body >> SECRET_BITS) as u16 & (PORT_COUNT - 1));
        let ip = Ipv4Addr::from((body >> (SECRET_BITS + PORT_BITS)) as u32);
        let mut secret = [0; SECRET_BYTES];
        secret.copy_from_slice(&(body as u64).to_be_bytes()[8 - SECRET_BYTES..]);
        Ok(Self { address: SocketAddrV4::new(ip, port), secret })
    }
}

fn symbol(letter: char) -> Option<u8> {
    let letter = match letter.to_ascii_uppercase() {
        'O' => '0',
        'I' | 'L' => '1',
        letter => letter,
    };
    ALPHABET.iter().position(|known| char::from(*known) == letter).map(|position| position as u8)
}

fn checksum(body: u128) -> u8 {
    Sha256::digest(body.to_be_bytes())[0] & 31
}

#[cfg(test)]
mod tests {
    use super::*;

    fn invite(ip: [u8; 4], port: u16, secret: Secret) -> Invite {
        Invite { address: SocketAddrV4::new(ip.into(), port), secret }
    }

    #[test]
    fn codes_carry_address_and_secret_and_survive_being_read_aloud() {
        for (ip, port, secret) in [([192, 168, 1, 20], FIRST_PORT, [1, 2, 3, 4, 5]), ([255; 4], FIRST_PORT + 7, [255; 5]), ([0; 4], FIRST_PORT + 3, [0; 5])] {
            let sent = invite(ip, port, secret);
            let text = sent.text();
            assert_eq!(text.len(), LENGTH + LENGTH / GROUP - 1);
            assert!(Invite::parse(&text) == Ok(sent));
            let spoken = text.to_lowercase().replace('-', " ").replace('0', "o").replace('1', "l");
            assert!(Invite::parse(&spoken) == Ok(sent), "{spoken}");
        }
    }

    #[test]
    fn typing_mistakes_are_caught_before_anything_is_sent() {
        let text = invite([10, 0, 0, 7], FIRST_PORT, [9, 8, 7, 6, 5]).text();
        let mut missed = 0;
        for place in (0..text.len()).filter(|place| text.as_bytes()[*place] != b'-') {
            for letter in ALPHABET.iter().filter(|letter| **letter != text.as_bytes()[place]) {
                let mut wrong = text.clone().into_bytes();
                wrong[place] = *letter;
                missed += usize::from(Invite::parse(&String::from_utf8(wrong).unwrap()).is_ok());
            }
        }
        assert!(missed < LENGTH * 31 / 16, "{missed}");
        for text in ["", "ABCD", "ABCD-EFGH-JKMN-PQR!", "ABCD-EFGH-JKMN-PQRS-T", "ÄÖÜß-ÄÖÜß-ÄÖÜß-ÄÖÜß"] {
            assert!(Invite::parse(text).is_err(), "{text}");
        }
    }

    #[test]
    fn every_invitation_gets_a_fresh_secret() {
        let address = SocketAddrV4::new(Ipv4Addr::LOCALHOST, FIRST_PORT);
        assert!(Invite::new(address).unwrap().secret != Invite::new(address).unwrap().secret);
    }
}
