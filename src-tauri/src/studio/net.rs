use reqwest::redirect::Policy;
use reqwest::{Client, Response, Url};
use std::time::Duration;

const TIMEOUT: Duration = Duration::from_secs(20);
const MOST_REDIRECTS: usize = 3;
pub const LEFT: &str = "Die Antwort kam von einer fremden Adresse. Es wurde nichts geladen.";

pub enum Trouble {
    Offline,
    Left,
    TooBig,
    Status(u16),
}

fn known(bases: &[&str]) -> Vec<Url> {
    bases.iter().filter_map(|base| Url::parse(base).ok()).collect()
}

pub fn is_known(bases: &[&str], url: &Url) -> bool {
    known(bases).iter().any(|base| base.origin() == url.origin())
}

pub fn client(bases: &[&str]) -> Result<Client, Trouble> {
    let known = known(bases);
    let stay = Policy::custom(move |attempt| {
        let allowed = known.iter().any(|base| base.origin() == attempt.url().origin()) && attempt.previous().len() <= MOST_REDIRECTS;
        if allowed { attempt.follow() } else { attempt.error(LEFT) }
    });
    Client::builder().timeout(TIMEOUT).redirect(stay).user_agent("l8editor").build().map_err(|_| Trouble::Offline)
}

pub async fn get(client: &Client, url: Url, headers: &[(&str, &str)]) -> Result<Response, Trouble> {
    let request = headers.iter().fold(client.get(url), |request, (name, value)| request.header(*name, *value));
    let response = request.send().await.map_err(|error| if error.is_redirect() { Trouble::Left } else { Trouble::Offline })?;
    match response.status().as_u16() {
        200 => Ok(response),
        status => Err(Trouble::Status(status)),
    }
}

pub async fn body(mut response: Response, most: usize) -> Result<Vec<u8>, Trouble> {
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|_| Trouble::Offline)? {
        if bytes.len() + chunk.len() > most {
            return Err(Trouble::TooBig);
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

pub fn address(base: &str, parts: &[&str]) -> Option<Url> {
    let mut url = Url::parse(base).ok()?;
    url.path_segments_mut().ok()?.pop_if_empty().extend(parts);
    Some(url)
}
