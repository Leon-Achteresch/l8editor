use std::collections::{HashMap, HashSet};

pub struct FreeNames {
    taken: HashSet<String>,
    next: HashMap<String, u64>,
}

impl FreeNames {
    pub fn beside<'a>(names: impl Iterator<Item = &'a str>) -> Self {
        Self { taken: names.map(str::to_string).collect(), next: HashMap::new() }
    }

    pub fn unique(&mut self, base: &str) -> String {
        if self.taken.insert(base.to_string()) { base.to_string() } else { self.numbered(base) }
    }

    pub fn numbered(&mut self, base: &str) -> String {
        let stem = base.trim_end_matches(|c: char| c.is_ascii_digit()).trim_end();
        let next = self.next.entry(stem.to_string()).or_insert(2);
        loop {
            let name = format!("{stem} {next}");
            *next += 1;
            if self.taken.insert(name.clone()) {
                return name;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_stay_unique_and_take_the_first_free_number() {
        let mut names = FreeNames::beside(["Ebene", "Ebene 3", "Titel"].into_iter());
        let made: Vec<String> = ["Ebene", "Ebene 3", "Ebene 2", "Neu", "Neu", "Titel"].iter().map(|base| names.unique(base)).collect();
        assert_eq!(made, ["Ebene 2", "Ebene 4", "Ebene 5", "Neu", "Neu 2", "Titel 2"]);
        assert_eq!(names.numbered("Frei"), "Frei 2");
    }
}
