use std::cell::RefCell;
use std::sync::{Condvar, Mutex, MutexGuard, PoisonError};

#[derive(Default)]
struct Room {
    shared: usize,
    alone: bool,
}

static ROOM: Mutex<Room> = Mutex::new(Room { shared: 0, alone: false });
static LEFT: Condvar = Condvar::new();

thread_local! {
    static SEAT: RefCell<Option<Seat>> = const { RefCell::new(None) };
}

pub enum Seat {
    Shared,
    Alone,
    Helping,
}

impl Drop for Seat {
    fn drop(&mut self) {
        let mut room = room();
        match self {
            Seat::Shared => room.shared -= 1,
            Seat::Alone => room.alone = false,
            Seat::Helping => {}
        }
        LEFT.notify_all();
    }
}

fn room() -> MutexGuard<'static, Room> {
    ROOM.lock().unwrap_or_else(PoisonError::into_inner)
}

pub fn share() {
    SEAT.with_borrow_mut(|seat| {
        seat.get_or_insert_with(|| {
            let mut room = LEFT.wait_while(room(), |room| room.alone).unwrap_or_else(PoisonError::into_inner);
            room.shared += 1;
            Seat::Shared
        });
    });
}

pub fn alone() {
    SEAT.take();
    let mut room = LEFT.wait_while(room(), |room| room.alone || room.shared > 0).unwrap_or_else(PoisonError::into_inner);
    room.alone = true;
    drop(room);
    SEAT.set(Some(Seat::Alone));
}

pub fn help() {
    SEAT.set(Some(Seat::Helping));
}
