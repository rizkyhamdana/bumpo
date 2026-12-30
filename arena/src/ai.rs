// Values represent preferred tactics, in order: props, wrestling, stealing,
// retaliation and hazards. Avoid inventing strong preferences from sparse data.
#[unsafe(no_mangle)]
pub extern "C" fn preference(count: f32, peak: f32, variation: f32) -> f32 {
    let evidence = count / (count + 3.);
    let dominant = if count > 0. && count == peak { 1. } else { 0. };
    0.6 * evidence + 0.25 * dominant + 0.15 * variation
}

#[unsafe(no_mangle)]
pub extern "C" fn priority(
    kind: u32,
    weight: f32,
    distance: f32,
    grudge: f32,
    carrier: bool,
    urgent: bool,
) -> f32 {
    let value = match kind {
        0 => {
            if carrier {
                74.
            } else {
                58.
            }
        }
        1 => 31. + weight * 67.,
        2 => 26. + weight * 63. + grudge * 32. + if carrier { 25. } else { 0. },
        3 => 19. + weight * 70. + if carrier { 24. } else { 0. },
        4 => grudge * (62. + weight * 90.),
        _ => 22. + weight * 72.,
    };
    value - distance * 4.
        + if urgent && (kind == 0 || carrier) {
            45.
        } else {
            0.
        }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn grudges_and_style_change_targets() {
        assert!(priority(4, 0.9, 3., 1., false, false) > priority(0, 0., 1., 0., true, false));
        assert!(priority(4, 0.9, 3., 0., false, false) < priority(0, 0., 1., 0., true, false));
        assert!(preference(4., 4., 0.) > preference(0., 4., 1.));
    }
}
