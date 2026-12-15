//! Input and focus rules for the tablet. DOM coordinates are in CSS pixels.
//! Build as a dependency-free WebAssembly module, or run rustc --test lib.rs.
mod shell;

#[no_mangle]
pub extern "C" fn gesture(dx: f64, dy: f64, held_ms: f64) -> i32 {
    let distance = dx.abs().max(dy.abs());
    if !distance.is_finite() { return -1; }
    if distance < 30.0 { return if held_ms >= 600.0 { 1 } else { 0 }; }
    let key = if dx.abs() > dy.abs() {
        if dx < 0.0 { 39 } else { 37 }
    } else if dy < 0.0 { 40 } else { 38 };
    let steps = (distance / 140.0).round().clamp(1.0, 6.0) as i32;
    (steps << 8) | key
}

#[no_mangle]
pub extern "C" fn seek_position(x:f64, left:f64, width:f64, seconds:f64) -> f64 {
    if width <= 0.0 || seconds <= 0.0 || !seconds.is_finite() { return -1.0; }
    ((x-left)/width).clamp(0.0, 1.0) * (seconds - 2.0).max(0.0)
}

// Compare directional focus candidates using the distance to their closest edge
// on the perpendicular axis. Reject controls behind the current item.
#[no_mangle]
pub extern "C" fn focus_cost(key:i32, x:f64, y:f64, left:f64, top:f64, right:f64, bottom:f64, weight:f64) -> f64 {
    let dx = (left + right) * 0.5 - x;
    let dy = (top + bottom) * 0.5 - y;
    let (forward, lateral, gap) = match key {
        37 | 39 => (if key == 37 {-dx} else {dx}, dy, (top-y).max(y-bottom)),
        38 | 40 => (if key == 38 {-dy} else {dy}, dx, (left-x).max(x-right)),
        _ => return f64::INFINITY,
    };
    if forward <= 4.0 { return f64::INFINITY; }
    forward + weight * gap.max(0.0) + lateral.abs() * 0.3
}

#[no_mangle]
pub extern "C" fn grid_move(index:i32, count:i32, cols:i32, key:i32) -> i32 {
    if index < 0 || index >= count || cols <= 0 {return -1;}
    match key {
        37 if index % cols > 0 => index-1,
        39 if index % cols < cols-1 && index < count-1 => index+1,
        38 if index >= cols => index-cols,
        40 if index/cols < (count-1)/cols => index.saturating_add(cols).min(count-1),
        _ => -1,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn taps() {assert_eq!(gesture(3.,-4.,130.),0); assert_eq!(gesture(0.,0.,650.),1);}
    #[test] fn swipes() {assert_eq!(gesture(-280.,2.,100.),551); assert_eq!(gesture(1.,-1400.,100.),1576);}
    #[test] fn scrub() {assert_eq!(seek_position(60.,10.,100.,122.),60.);assert_eq!(seek_position(2.,0.,0.,1.),-1.);}
    #[test] fn focus() {assert_eq!(focus_cost(39,0.,0.,10.,-5.,20.,5.,3.),15.);assert!(focus_cost(37,0.,0.,10.,-5.,20.,5.,3.).is_infinite());}
    #[test] fn grid() {assert_eq!(grid_move(6,9,7,40),8);assert_eq!(grid_move(6,9,7,39),-1);assert_eq!(grid_move(7,9,7,37),-1);}
}

