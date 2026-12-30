use super::*;
// Half the side of a square lid.
pub const LID: f32 = 1.;
// Ticks since a lid was stepped on: it cracks, stays open, then swings back.
const CRACKED: u32 = 45;
const CLOSING: u32 = 270;
const RESET: u32 = 345;
// Below this height a body belongs to the hole it fell into.
pub const FALLING: f32 = -0.05;
pub type Lids = [u32; layout::LIDS];

fn inside(pos: Vec2, lid: Vec2, half: f32) -> bool {
    (pos - lid).abs().cmple(Vec2::splat(half)).all()
}
pub fn over_hole(map: &Layout, lids: Lids, pos: Vec2) -> bool {
    map.lids
        .iter()
        .zip(lids)
        .any(|(&lid, t)| (CRACKED + 1..=CLOSING).contains(&t) && inside(pos, lid, LID))
}
pub fn floor(map: &Layout, lids: Lids, y: f32, pos: Vec2) -> f32 {
    if y < FALLING || over_hole(map, lids, pos) {
        f32::NEG_INFINITY
    } else {
        map.ground(pos)
    }
}
// The walls of the shaft stop a falling body from sliding out under the deck.
pub fn shaft(map: &Layout, pos: Vec2) -> Vec2 {
    let lid = map
        .lids
        .into_iter()
        .min_by(|a, b| a.distance(pos).total_cmp(&b.distance(pos)))
        .unwrap();
    pos.clamp(lid - 0.7, lid + 0.7)
}

const CARELESS: u32 = 3;
const FIRST: u32 = 420;
const EVERY: u32 = 540;
const WARNING: u32 = 75;
const REACH: f32 = 11.5;
#[derive(Clone, Copy)]
pub struct Roller {
    pub pos: Vec2,
    pub dir: f32,
    pub warning: bool,
}
// The ball crosses along the front or back edge, decided anew each time.
pub fn roller(time: u32, seed: u32) -> Option<Roller> {
    let since = time.checked_sub(FIRST)?;
    let (round, t) = (since / EVERY, since % EVERY);
    let noise = (round + 1).wrapping_mul(2654435761) ^ seed.wrapping_mul(40503);
    let side = if noise >> 13 & 1 == 1 { 1. } else { -1. };
    let dir = if noise >> 17 & 1 == 1 { 1. } else { -1. };
    let travelled = t.saturating_sub(WARNING) as f32 * 9. / 60.;
    (travelled <= 2. * REACH).then(|| Roller {
        pos: vec2(dir * (travelled - REACH), 4.6 * side),
        dir,
        warning: t < WARNING,
    })
}

impl Game {
    pub(super) fn trapdoors(&mut self) {
        let bodies = &self.b[..self.n + PROPS];
        for (t, lid) in self.lids.iter_mut().zip(self.map.lids) {
            if *t > 0 {
                *t = (*t + 1) % RESET
            } else if bodies
                .iter()
                .any(|p| p.free() && (FALLING..0.1).contains(&p.y) && inside(p.pos, lid, LID - 0.1))
            {
                *t = 1
            }
        }
    }
    pub(super) fn danger(&self, pos: Vec2) -> bool {
        if self.peel_near(pos) {
            return true;
        }
        self.map
            .lids
            .iter()
            .zip(self.lids)
            .any(|(&lid, t)| (1..=CLOSING).contains(&t) && inside(pos, lid, LID + 0.35))
            || roller(self.time, self.seed)
                .is_some_and(|r| (pos.y - r.pos.y).abs() < 1.35 && (pos.x - r.pos.x) * r.dir > -1.)
    }
    // Bots walk around what they notice. Every few glances they notice nothing.
    pub(super) fn sidestep(&self, i: usize, mut k: Input) -> Input {
        let p = self.b[i];
        if (self.time / 90 + i as u32 * 3).is_multiple_of(CARELESS) {
            return k;
        }
        let dir = vec2(k.x as f32, k.z as f32).normalize_or_zero();
        let safe = |angle: f32| {
            let turned = Vec2::from_angle(angle).rotate(dir);
            [0.5, 1.1]
                .iter()
                .all(|&d| !self.danger(p.pos + turned * d))
                .then_some(turned)
        };
        if safe(0.).is_some() {
            return k;
        }
        if let Some((&lid, _)) = self
            .map
            .lids
            .iter()
            .zip(self.lids)
            .find(|&(&lid, t)| t > 0 && t <= CRACKED && inside(p.pos, lid, LID + 0.2))
        {
            let out = p.pos - lid + dir * 0.4;
            let out = if out.x.abs() > out.y.abs() {
                vec2(out.x.signum(), 0.)
            } else {
                vec2(0., out.y.signum())
            };
            k.x = (out.x * 100.) as i8;
            k.z = (out.y * 100.) as i8;
            return k;
        }
        // Fan out from the wanted heading, else run for the middle.
        let turned = [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6]
            .into_iter()
            .find_map(safe)
            .unwrap_or_else(|| (vec2(p.pos.x * 0.8, 0.) - p.pos).normalize_or_zero());
        k.x = (turned.x * 100.) as i8;
        k.z = (turned.y * 100.) as i8;
        k
    }
}
