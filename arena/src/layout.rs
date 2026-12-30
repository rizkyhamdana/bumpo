use super::*;
pub const LIDS: usize = 2;
const HILL_RADIUS: f32 = 1.8;
const HILL_HEIGHT: f32 = 0.95;

// Everything that stands in a fixed spot for one match.
#[derive(Clone, Copy)]
pub struct Layout {
    pub hill: Vec2,
    pub pivot: Vec2,
    pub fan: Vec2,
    pub pad: Vec2,
    pub button: Vec2,
    pub lids: [Vec2; LIDS],
    pub homes: [Vec2; PROPS],
    // Where power-ups take turns to appear.
    pub gifts: [Vec2; 4],
}
// The hand-placed arena. Seed 0 keeps it for tests, menus and comparisons.
const CLASSIC: Layout = Layout {
    hill: vec2(5., 3.7),
    pivot: vec2(-2.6, 1.8),
    fan: vec2(6., 1.),
    pad: vec2(-6., -3.),
    button: vec2(2.8, 1.55),
    lids: [vec2(-2.9, -3.1), vec2(8.1, 2.4)],
    homes: [vec2(3., -2.7)],
    gifts: [
        vec2(-4.8, -1.3),
        vec2(4.8, -1.3),
        vec2(0., -4.3),
        vec2(-0.2, 4.6),
    ],
};
pub fn start(i: usize, n: usize) -> Vec2 {
    let a = std::f32::consts::TAU * i as f32 / n as f32;
    vec2(4. * a.sin(), 3. * a.cos())
}

struct Dice(u32);
impl Dice {
    fn between(&mut self, low: f32, high: f32) -> f32 {
        self.0 = self.0.wrapping_mul(1664525).wrapping_add(1013904223);
        low + (high - low) * (self.0 >> 12) as f32 / (1 << 20) as f32
    }
}
struct Plan {
    dice: Dice,
    taken: Vec<(Vec2, f32)>,
}
impl Plan {
    // A free spot `radius` wide, at least `centre` away from the crown.
    fn spot(&mut self, radius: f32, centre: f32, fits: impl Fn(Vec2) -> bool) -> Option<Vec2> {
        (0..90).find_map(|_| {
            let p = vec2(self.dice.between(-8., 8.), self.dice.between(-3.4, 3.4));
            let free = self.taken.iter().all(|&(q, r)| p.distance(q) > r + radius);
            (p.length() > centre && fits(p) && free).then(|| {
                self.taken.push((p, radius));
                p
            })
        })
    }
}
impl Layout {
    pub fn new(seed: u32, players: usize) -> Self {
        if seed == 0 {
            return CLASSIC;
        }
        // A crowded draw starts over with the next numbers.
        (0..200)
            .find_map(|attempt| {
                Self::draw(
                    seed.wrapping_mul(2654435761).wrapping_add(attempt * 7919),
                    players,
                )
            })
            .unwrap_or(CLASSIC)
    }
    fn draw(seed: u32, players: usize) -> Option<Self> {
        let mut plan = Plan {
            dice: Dice(seed),
            // Players start here, and return to the first spot after a fall.
            taken: (0..players).map(|i| (start(i, players), 0.7)).collect(),
        };
        let side = if plan.dice.between(0., 1.) < 0.5 {
            -1.
        } else {
            1.
        };
        let hill = vec2(
            plan.dice.between(4.2, 6.9),
            side * plan.dice.between(3.3, 4.),
        );
        for x in [-hill.x, hill.x] {
            plan.taken.push((vec2(x, hill.y), HILL_RADIUS - 0.1))
        }
        // The swinging mallet needs the most room, so it goes first. Only lids
        // and the trampoline may lie in the path of the punching gloves.
        let beside_gloves = |p: Vec2| (p.y + 0.45).abs() > 1.75;
        let pivot = plan.spot(1.65, 2.9, |p| beside_gloves(p) && p.x.abs() < 6.5)?;
        let fan = plan.spot(1., 2.6, |p| beside_gloves(p) && p.x.abs() > 3.)?;
        let mut lids = [Vec2::ZERO; LIDS];
        for lid in &mut lids {
            *lid = plan.spot(1.3, 2.3, |p| p.y.abs() < 3.1)?
        }
        Some(Self {
            hill,
            pivot,
            fan,
            lids,
            pad: plan.spot(1., 2.2, |_| true)?,
            button: plan.spot(0.75, 1.9, beside_gloves)?,
            homes: [plan.spot(0.5, 1.4, |_| true)?],
            gifts: [
                plan.spot(0.9, 2.4, |p| p.x < -2.)?,
                plan.spot(0.9, 2.4, |p| p.x > 2.)?,
                plan.spot(0.9, 2.4, |p| p.y < 0.)?,
                plan.spot(0.9, 2.4, |p| p.y > 0.)?,
            ],
        })
    }
    // Two low conical hills, mirrored left and right.
    pub fn ground(&self, pos: Vec2) -> f32 {
        let d = vec2(pos.x.abs(), pos.y).distance(self.hill);
        HILL_HEIGHT * (1. - d / HILL_RADIUS).max(0.)
    }
    pub fn hills(&self) -> [f32; 4] {
        [self.hill.x, self.hill.y, HILL_RADIUS, HILL_HEIGHT]
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn every_seed_is_playable_and_most_differ() {
        let mut seen = std::collections::HashSet::new();
        for seed in 1..10000 {
            for n in 2..=4 {
                let map = Layout::new(seed, n);
                assert_ne!(map.pad, CLASSIC.pad, "seed {seed} fell back");
                for i in 0..n {
                    let p = start(i, n);
                    assert!(map.lids.iter().all(|l| l.distance(p) >= 2.));
                    assert!(map.pivot.distance(p) > 2.3 && map.fan.distance(p) > 1.6);
                }
                assert!(map.lids.iter().all(|l| l.length() > 2.));
                for (i, a) in map.lids.iter().enumerate() {
                    assert!(map.lids[..i].iter().all(|b| a.distance(*b) > 2.5));
                }
            }
            let map = Layout::new(seed, 4);
            seen.insert((map.pivot.x * 10.) as i32 * 1000 + (map.fan.x * 10.) as i32);
        }
        assert!(seen.len() > 3000);
    }
}
