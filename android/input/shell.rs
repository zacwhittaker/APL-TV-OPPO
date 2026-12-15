//! Tablet application shell. Handles dynamic tabs, keyboard events and overlays.
//! JS holds the DOM / service objects. Only live numeric handles cross the boundary.
use std::cell::RefCell;

#[derive(Default)]
struct Shell {
    overlays: Vec<u32>,
    selected: i32,
    count: i32,
    in_view: bool,
}

thread_local! {
    static SHELL: RefCell<Shell> = RefCell::new(Shell::default());
}

#[no_mangle]
pub extern "C" fn push_screen(handle: u32) {
    SHELL.with(|state| {
        let mut s = state.borrow_mut();
        s.overlays.retain(|&id| id != handle);
        if handle != 0 { s.overlays.push(handle); }
    });
}

#[no_mangle]
pub extern "C" fn pop_screen(handle: u32) {
    SHELL.with(|state| state.borrow_mut().overlays.retain(|&id| id != handle));
}

#[no_mangle]
pub extern "C" fn top_screen() -> u32 {
    SHELL.with(|state| state.borrow().overlays.last().copied().unwrap_or(0))
}

#[no_mangle]
pub extern "C" fn set_tabs(count: i32, selected: i32, in_view: bool) {
    SHELL.with(|state| {
        let mut s = state.borrow_mut();
        s.count = count.max(0);
        s.selected = if (0..count).contains(&selected) { selected } else { 0 };
        s.in_view = in_view;
    });
}

// Actions returned to the host. It carries out DOM changes and platform calls
// outside the borrow, so an enter handler may synchronously open a dialog.
#[repr(i32)]
#[derive(Clone, Copy, Debug, PartialEq)]
enum Action {
    Ignore, Edge, Move, Enter, ReturnHome, Quit, Tune, ViewKey, ViewBack, ViewOk,
}

impl Shell {
    fn key(&mut self, key: i32, home: bool) -> Action {
        use self::Action::*;
        let back = matches!(key, 10009 | 27 | 8);
        if self.in_view {
            return if back { ViewBack } else if key == 13 { ViewOk } else { ViewKey };
        }
        match key {
            37 | 39 => {
                let next = self.selected + if key == 37 { -1 } else { 1 };
                if !(0..self.count).contains(&next) { return Edge; }
                self.selected = next;
                Move
            }
            13 | 40 if self.count > 0 => Enter,
            48..=57 | 96..=105 | 427 | 428 => Tune,
            _ if back && home => Quit,
            _ if back => ReturnHome,
            _ => Ignore,
        }
    }
}

#[no_mangle]
pub extern "C" fn shell_key(key: i32, home: bool) -> i32 {
    SHELL.with(|state| state.borrow_mut().key(key, home) as i32)
}

#[no_mangle]
pub extern "C" fn selected_tab() -> i32 {
    SHELL.with(|state| state.borrow().selected)
}

// Built-in tabs are followed by a dynamic set of media servers before Search.
#[no_mangle]
pub extern "C" fn tab_at(mut slot: i32, guide: bool, sports: bool, servers: i32) -> i32 {
    if slot < 0 || servers < 0 { return -1; }
    for id in 0..6 {
        if (id == 2 && !guide) || (id == 3 && !sports) { continue; }
        if slot == 0 { return id; }
        slot -= 1;
    }
    if slot < servers { return slot.saturating_add(8); }
    match slot - servers { 0 => 6, 1 => 7, _ => -1 }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn nested_screens() {
        push_screen(4); push_screen(5); push_screen(4);
        assert_eq!(top_screen(), 4);
        pop_screen(4); assert_eq!(top_screen(), 5);
        pop_screen(5); assert_eq!(top_screen(), 0);
    }
    #[test]
    fn custom_tabs() {
        let order: Vec<_> = (0..9).map(|n| tab_at(n, false, false, 2)).collect();
        assert_eq!(order, [0,1,4,5,8,9,6,7,-1]);
        assert_eq!(tab_at(3, true, true, 0), 3);
    }
    #[test]
    fn navigate() {
        use self::Action::*;
        let mut s = Shell { count: 3, ..Shell::default() };
        assert_eq!(s.key(37,true), Edge);
        assert_eq!(s.key(39,true), Move);
        assert_eq!(s.selected, 1);
        assert_eq!(s.key(40,false), Enter);
        assert_eq!(s.key(10009,false), ReturnHome);
        assert_eq!(s.key(27,true), Quit);
        assert_eq!(s.key(427,true), Tune);
        s.in_view = true;
        assert_eq!(s.key(13,false), ViewOk);
        assert_eq!(s.key(8,false), ViewBack);
        assert_eq!(s.key(40,false), ViewKey);
    }
}
