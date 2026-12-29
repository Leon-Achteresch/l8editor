use std::collections::BTreeSet;

use l8engine_project::{ItemKind, LayerId};
use serde_json::{Value, json};

use super::*;

const LEVELS: [u32; 3] = [4, 12, 300];
const ROUNDS: usize = 160;
const SEEDS: u64 = 120;

struct Dice(u64);

impl Dice {
    fn roll(&mut self, sides: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        (self.0 % sides as u64) as usize
    }
}

fn run(s: &mut Session, id: &str, params: Value) -> Result<Value, String> {
    s.execute(id, params).map_err(|error| error.to_string())
}

fn agent<T>(s: &mut Session, label: &'static str, fresh: bool, work: impl FnOnce(&mut Session) -> T) -> (T, AgentChange) {
    s.begin_agent_call(label, fresh);
    let result = work(s);
    (result, s.end_agent_call())
}

fn add(s: &mut Session, name: &str) {
    let step = json!({"command": "comp.new", "params": {"name": name, "width": 16, "height": 16}});
    run(s, "engine.batch", json!({"label": name, "steps": [step]})).unwrap();
}

fn labels(s: &Session) -> Vec<&str> {
    s.history.undo.iter().map(|(label, _)| label.as_str()).collect()
}

fn comps(s: &Session, who: char) -> BTreeSet<String> {
    let names = s.project.items.values().filter(|item| matches!(item.kind, ItemKind::Comp(_))).map(|item| item.name.clone());
    names.filter(|name| name.starts_with(who)).collect()
}

fn user_states(s: &Session) -> Vec<String> {
    let mut found: Vec<String> = s.history_tree().into_iter().map(|node| node.label).filter(|label| label.starts_with('U')).collect();
    found.sort();
    found
}

fn agent_steps(s: &Session) -> usize {
    s.history.undo.iter().filter(|(label, _)| is_agent(label)).count()
}

fn tracked(s: &Session, layer: LayerId) -> usize {
    let layers = s.project.comps().flat_map(|(_, comp)| &comp.layers);
    let points = layers.filter(|found| found.id == layer).flat_map(|layer| layer.trackers()).flat_map(|(group, _)| group.track_points());
    points.filter_map(|point| point.get("featureCenter")).map(|center| center.keys.len()).sum()
}

fn stage(levels: u32) -> (Session, [LayerId; 2]) {
    let mut s = Session::default();
    s.prefs.general.undo_levels = levels;
    run(&mut s, "comp.new", json!({"name": "Stage", "width": 64, "height": 36, "duration": 2, "frameRate": 30})).unwrap();
    let layers = [0, 1].map(|_| {
        let layer = run(&mut s, "layer.newSolid", json!({"color": "#808080"})).unwrap()["layer"].as_u64().unwrap();
        run(&mut s, "track.new", json!({"layer": layer})).unwrap();
        LayerId(layer)
    });
    s.history = History::default();
    (s, layers)
}

fn analyse(s: &mut Session, layer: LayerId) -> Result<Value, String> {
    let comp = s.project.comps().find(|(_, comp)| comp.layer(layer).is_some()).map(|(id, _)| id.0);
    run(s, "track.analyze", json!({"comp": comp, "layer": layer.0, "start": 0}))
}

fn deliver_results(s: &mut Session) {
    for job in s.held_jobs() {
        s.poll_job(&job);
    }
}

fn later(s: &mut Session, name: String) {
    let label = name.clone();
    s.spawn_task("test", label, false, move |_| {
        Ok(Box::new(move |s: &mut Session| {
            add(s, &name);
            Ok(Value::Null)
        }))
    })
    .unwrap();
}

fn finish_jobs(s: &mut Session) {
    while !s.held_jobs().is_empty() {
        deliver_results(s);
        std::thread::sleep(std::time::Duration::from_millis(1));
    }
}

fn jump(s: &mut Session, dice: &mut Dice) {
    let states = s.history_tree();
    let target = states[dice.roll(states.len())].id.clone();
    assert!(s.goto_history(&target));
}

fn user_turn(s: &mut Session, dice: &mut Dice, name: String, layer: LayerId) {
    match dice.roll(11) {
        10 => later(s, name),
        0..=4 => add(s, &name),
        5..=6 => drop(s.undo()),
        7 => drop(s.redo()),
        8 => jump(s, dice),
        _ => drop(analyse(s, layer)),
    }
}

fn agent_turn(s: &mut Session, dice: &mut Dice, round: usize, layer: LayerId) {
    for action in 0..=dice.roll(3) {
        match dice.roll(13) {
            12 => later(s, format!("A{round}.{action}")),
            0..=5 => add(s, &format!("A{round}.{action}")),
            6..=7 => (0..=dice.roll(6)).for_each(|_| drop(s.undo())),
            8 => (0..=dice.roll(3)).for_each(|_| drop(s.redo())),
            9 => jump(s, dice),
            10 => drop(run(s, "track.status", json!({}))),
            _ => drop(analyse(s, layer)),
        }
    }
}

#[test]
fn no_step_of_the_user_is_lost_whatever_agents_do_in_between() {
    for seed in 1..=SEEDS {
        let levels = LEVELS[seed as usize % LEVELS.len()];
        let (mut s, [own, theirs]) = stage(levels);
        let mut dice = Dice(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15));
        let (mut in_a_row, mut user_turns, mut answers) = (false, 0, 0);
        for round in 0..ROUNDS {
            if dice.roll(4) == 0 {
                let (states, shown, steps) = (user_states(&s), comps(&s, 'U'), agent_steps(&s));
                deliver_results(&mut s);
                let now = user_states(&s);
                let own_result = now.iter().any(|state| !states.contains(state));
                assert!(own_result || states.iter().all(|state| now.contains(state)), "seed {seed} round {round}");
                assert!(shown.is_subset(&comps(&s, 'U')), "seed {seed} round {round}");
                in_a_row &= s.history.undo.last().is_some_and(|(label, _)| is_agent(label));
                answers += agent_steps(&s).saturating_sub(steps);
            }
            if dice.roll(6) == 0 {
                s.history.trail = None;
                s.history.join_agent_steps();
            }
            if dice.roll(5) < 2 {
                user_turn(&mut s, &mut dice, format!("U{round}"), own);
                (in_a_row, user_turns) = (false, user_turns + 1);
                continue;
            }
            let (states, shown, points, steps) = (user_states(&s), comps(&s, 'U'), tracked(&s, own), agent_steps(&s));
            let before = labels(&s).join(",");
            let who = [ANSWER_LABEL, PROGRAM_LABEL][dice.roll(2)];
            let fresh = who == ANSWER_LABEL && dice.roll(4) == 0;
            answers += usize::from(fresh);
            let ((), change) = agent(&mut s, who, fresh, |s| agent_turn(s, &mut dice, round, theirs));
            let at = format!("seed {seed} round {round} levels {levels}: {before} -> {}", labels(&s).join(","));
            assert_eq!(user_states(&s), states, "{at}");
            assert_eq!(comps(&s, 'U'), shown, "{at}");
            assert!(tracked(&s, own) >= points, "{at}");
            assert!(!in_a_row || fresh || agent_steps(&s) <= steps, "{at}");
            assert!(agent_steps(&s) <= user_turns + answers + 1, "{at}");
            in_a_row = (change.begun.is_some() || change.joined.is_some()) && !s.history.grows_a_branch(&s.project);
        }
        finish_jobs(&mut s);
        if levels as usize > ROUNDS {
            let mut left = comps(&s, 'U').len();
            while s.undo() {
                let now = comps(&s, 'U').len();
                assert!(now.abs_diff(left) <= 1, "seed {seed}");
                left = now;
            }
            assert_eq!((left, comps(&s, 'A').len()), (0, 0), "seed {seed}");
        }
    }
}

#[test]
fn an_agent_undoes_single_steps_of_its_own_and_stops_at_the_user() {
    let (mut s, _) = stage(32);
    add(&mut s, "U1");
    agent(&mut s, ANSWER_LABEL, true, |s| ["A1", "A2"].map(|name| add(s, name)));
    agent(&mut s, ANSWER_LABEL, true, |s| add(s, "A3"));
    assert_eq!(labels(&s), ["U1", ANSWER_LABEL, ANSWER_LABEL]);
    let undone = |s: &mut Session, steps: usize| agent(s, PROGRAM_LABEL, false, |s| (0..steps).filter(|_| s.undo()).count()).0;
    assert_eq!(undone(&mut s, 1), 1);
    assert_eq!((labels(&s), comps(&s, 'A').len()), (vec!["U1", ANSWER_LABEL], 2));
    assert_eq!(undone(&mut s, 9), 1);
    assert_eq!((labels(&s), comps(&s, 'A').len(), comps(&s, 'U').len()), (vec!["U1"], 0, 1));
    agent(&mut s, PROGRAM_LABEL, false, |s| assert!(s.redo()));
    assert_eq!(labels(&s), ["U1", PROGRAM_LABEL]);
    assert!(s.undo() && s.redo());
    assert_eq!(comps(&s, 'A').len(), 2);
}

#[test]
fn steps_the_user_took_back_stay_reachable_after_an_agent_goes_on() {
    let (mut s, _) = stage(32);
    agent(&mut s, PROGRAM_LABEL, false, |s| add(s, "A1"));
    add(&mut s, "U1");
    s.undo();
    let ((), change) = agent(&mut s, PROGRAM_LABEL, false, |s| add(s, "A2"));
    assert!(change.begun.is_some());
    agent(&mut s, PROGRAM_LABEL, false, |s| (0..9).for_each(|_| drop(s.undo())));
    assert_eq!((labels(&s), user_states(&s)), (vec![PROGRAM_LABEL], vec!["U1".to_string()]));
    let kept = s.history_tree().into_iter().find(|node| node.label == "U1").unwrap();
    assert!(s.goto_history(&kept.id));
    assert_eq!((comps(&s, 'U').len(), comps(&s, 'A').len()), (1, 1));
}

#[test]
fn an_analysis_belongs_to_whoever_started_it() {
    for by_agent in [true, false] {
        let (mut s, [layer, _]) = stage(32);
        let start = |s: &mut Session| analyse(s, layer).unwrap();
        if by_agent {
            drop(agent(&mut s, PROGRAM_LABEL, false, start))
        } else {
            drop(start(&mut s))
        }
        let edit = |s: &mut Session| if by_agent { add(s, "U1") } else { drop(agent(s, PROGRAM_LABEL, false, |s| add(s, "A1"))) };
        edit(&mut s);
        finish_jobs(&mut s);
        assert_eq!((s.history.undo.len(), tracked(&s, layer)), (2, 60));
        s.undo();
        assert_eq!((comps(&s, 'U').len(), comps(&s, 'A').len(), tracked(&s, layer)), (0, 0, 60), "by agent {by_agent}");
        s.undo();
        assert_eq!(tracked(&s, layer), 0);
        assert!(s.redo() && s.redo());
        assert_eq!(tracked(&s, layer), 60);
    }
}

#[test]
fn undoing_the_start_of_an_analysis_ends_it() {
    for by_agent in [true, false] {
        let (mut s, [layer, _]) = stage(32);
        let turn = |s: &mut Session, work: &dyn Fn(&mut Session)| if by_agent { drop(agent(s, PROGRAM_LABEL, false, work)) } else { work(s) };
        turn(&mut s, &|s| drop(analyse(s, layer).unwrap()));
        turn(&mut s, &|s| assert!(s.undo()));
        finish_jobs(&mut s);
        assert_eq!((tracked(&s, layer), labels(&s).len()), (0, 0), "by agent {by_agent}");
    }
}

#[test]
fn an_analysis_ends_when_the_user_goes_to_another_branch() {
    let (mut s, [layer, _]) = stage(32);
    add(&mut s, "U1");
    analyse(&mut s, layer).unwrap();
    let analysed = s.history_tree().into_iter().find(|node| node.current).unwrap().id;
    s.undo();
    add(&mut s, "U2");
    let other = s.history_tree().into_iter().find(|node| node.current).unwrap().id;
    finish_jobs(&mut s);
    assert!(s.goto_history(&analysed));
    analyse(&mut s, layer).unwrap();
    assert!(s.goto_history(&other));
    finish_jobs(&mut s);
    assert_eq!((tracked(&s, layer), labels(&s)), (0, vec!["U1", "U2"]));
}

#[test]
fn an_agent_keeps_its_analysis_when_it_undoes_a_later_step() {
    let (mut s, [layer, _]) = stage(32);
    agent(&mut s, PROGRAM_LABEL, false, |s| add(s, "A1"));
    agent(&mut s, PROGRAM_LABEL, false, |s| drop(analyse(s, layer).unwrap()));
    agent(&mut s, PROGRAM_LABEL, false, |s| add(s, "A2"));
    finish_jobs(&mut s);
    agent(&mut s, PROGRAM_LABEL, false, |s| assert!(s.undo()));
    assert_eq!((labels(&s).len(), comps(&s, 'A').len(), tracked(&s, layer)), (1, 1, 60));
    agent(&mut s, PROGRAM_LABEL, false, |s| assert!(s.undo()));
    assert_eq!((labels(&s).len(), comps(&s, 'A').len(), tracked(&s, layer)), (1, 1, 0));
}

fn renamed(s: &mut Session, layer: &str, name: &str) {
    let id = s.active_comp().unwrap().layers.iter().find(|entry| entry.name.starts_with(layer)).unwrap().id.0;
    run(s, "layer.rename", json!({"layer": id, "name": format!("{layer} {name}")})).unwrap();
}

fn with_a_large_layer() -> Session {
    let mut s = Session::default();
    run(&mut s, "comp.new", json!({"width": 16, "height": 16, "duration": 1})).unwrap();
    run(&mut s, "layer.newText", json!({"text": "x".repeat(256_000), "name": "large"})).unwrap();
    s.history.clear();
    for n in 0..5 {
        renamed(&mut s, "large", &format!("U{n}"));
    }
    s
}

#[test]
fn large_answers_never_push_out_steps_of_the_user() {
    for (most, users) in [(6_900, 5), (0, 3)] {
        let mut s = with_a_large_layer();
        crate::history::memory::MOST.set(most);
        for n in 0..10 {
            agent(&mut s, ANSWER_LABEL, true, |s| renamed(s, "large", &format!("A{n}")));
        }
        let found = labels(&s);
        assert_eq!((found.len(), found[users], agent_steps(&s)), (users + 1, ANSWERS_LABEL, 1), "{most}: {found:?}");
        assert!(s.history.objects(&s.project.clone()) <= most.max(4_600));
        let shown = |s: &Session| s.active_comp().unwrap().layers[0].name.clone();
        for step in (4 - users as i32 + 1..5).rev() {
            assert!(s.undo());
            assert_eq!(shown(&s), format!("large U{step}"));
        }
        assert!(s.undo() && !s.undo());
    }
    crate::history::memory::MOST.set(l8engine_project::limits::MAX_OBJECTS);
}

#[test]
fn an_analysis_stays_with_its_step_when_steps_are_joined() {
    for early in [true, false] {
        let (mut s, [layer, _]) = stage(32);
        add(&mut s, "U1");
        agent(&mut s, ANSWER_LABEL, true, |s| add(s, "A1"));
        agent(&mut s, ANSWER_LABEL, true, |s| drop(analyse(s, layer).unwrap()));
        assert!(s.history.join_agent_steps() && !s.history.join_agent_steps());
        assert_eq!(labels(&s), ["U1", ANSWERS_LABEL]);
        if early {
            s.undo();
        }
        finish_jobs(&mut s);
        if !early {
            assert_eq!(tracked(&s, layer), 60);
            s.undo();
        }
        assert_eq!((tracked(&s, layer), comps(&s, 'A').len(), comps(&s, 'U').len()), (0, 0, 1), "early {early}");
        s.undo();
        assert_eq!(tracked(&s, layer), 0);
    }
}

#[test]
fn a_change_after_undoing_more_than_the_limit_keeps_has_its_own_step() {
    for levels in [1, 4, 32] {
        let (mut s, _) = stage(levels);
        add(&mut s, "U1");
        agent(&mut s, PROGRAM_LABEL, false, |s| (0..levels).for_each(|n| add(s, &format!("A{n}"))));
        agent(&mut s, PROGRAM_LABEL, false, |s| while s.undo() {});
        let before = labels(&s).len();
        agent(&mut s, PROGRAM_LABEL, false, |s| {
            while s.redo() {}
            add(s, "A last");
            while s.undo() {}
        });
        assert_eq!(labels(&s).len() > before, !comps(&s, 'A').is_empty(), "{levels}");
    }
}

#[test]
fn changes_without_a_step_keep_the_steps_the_user_took_back() {
    let grouped = |s: &mut Session| drop(run(s, "clip.rippleDelete", json!({})).unwrap());
    let half = |s: &mut Session| drop(run(s, "view.res.half", json!({})).unwrap());
    let changes: [(&str, &dyn Fn(&mut Session)); 4] = [
        ("grouped", &grouped),
        ("resolution", &half),
        ("resolution by an agent", &|s| drop(agent(s, PROGRAM_LABEL, false, half))),
        ("resolution before going back", &|s| {
            half(s);
            assert!(s.redo() && s.undo());
        }),
    ];
    for (name, change) in changes {
        let (mut s, _) = stage(32);
        add(&mut s, "U1");
        add(&mut s, "U2");
        s.undo();
        add(&mut s, "U3");
        s.undo();
        let stage = s.project.comps().find(|(_, comp)| !comp.layers.is_empty()).map(|(id, _)| id.0);
        run(&mut s, "comp.open", json!({"comp": stage})).unwrap();
        change(&mut s);
        add(&mut s, "U4");
        for step in ["U2", "U3"] {
            let found = s.history_tree().into_iter().find(|node| node.label == step).unwrap_or_else(|| panic!("{name}: {step} is gone"));
            assert!(s.goto_history(&found.id));
            assert!(comps(&s, 'U').contains(step), "{name}");
        }
    }
}

#[test]
fn a_step_of_the_user_named_like_an_agent_stays_one_of_the_user() {
    let (mut s, _) = stage(32);
    add(&mut s, PROGRAM_LABEL);
    agent(&mut s, PROGRAM_LABEL, false, |s| {
        add(s, "A1");
        while s.undo() {}
    });
    assert_eq!(s.history.undo.len(), 1);
    assert_eq!(comps(&s, 'M').len(), 1);
}
