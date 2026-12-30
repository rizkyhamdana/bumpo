use super::*;
use glam::{Vec3, vec3};
type Points = [Vec3; 11];
const REST: Points = [
    vec3(0., 0.4, 0.),
    vec3(0., 1.48, 0.),
    vec3(0., 2.04, 0.),
    vec3(0.905, 1.53, 0.13),
    vec3(1.24, 1.398, 0.24),
    vec3(1.41, 1.3, 0.39),
    vec3(0.65, 0.4, 0.),
    vec3(-0.905, 1.53, 0.13),
    vec3(-1.24, 1.398, 0.24),
    vec3(-1.41, 1.3, 0.39),
    vec3(-0.65, 0.4, 0.),
];
const R: [f32; 11] = [
    0.48, 0.72, 0.86, 0.22, 0.22, 0.29, 0.39, 0.22, 0.22, 0.29, 0.39,
];
pub(super) struct Doll {
    pub points: Points,
    last: Points,
    pub age: u32,
}
impl Doll {
    pub fn new(p: &Body, previous: Option<&Self>) -> Self {
        let points = previous.map_or(REST, |d| d.points);
        let last = std::array::from_fn(|i| {
            let v = points[i];
            let t = (v.y - 1.12) * 0.017;
            v - vec3(
                p.v.perp_dot(p.dir) * t + 0.045 * v.y,
                (i as f32 * 4.).sin() * 0.12,
                p.v.dot(p.dir) * t + 0.035 * v.x,
            )
        });
        Self {
            points,
            last,
            age: 0,
        }
    }
    pub fn step(&mut self, id: usize, players: &[Body], hammer: Vec2) {
        let p = players[id];
        if p.owner.is_some() {
            // Keep the trunk across the carrier's palms. Flail only the free limbs.
            self.age += 1;
            let phase = self.age as f32 * 0.32;
            self.points = REST.map(|v| vec3(v.y - 1.54, 0.55 - v.x, v.z));
            for (arm, sign) in [(3, 1.), (7, -1.)] {
                let kick = (phase * sign).sin();
                self.points[arm] += vec3(0., sign * 0.18, 0.49);
                self.points[arm + 1] = self.points[arm] + vec3(-0.16, -sign * 0.18, 0.31);
                self.points[arm + 2] = self.points[arm + 1] + vec3(0.18 * kick, -sign * 0.08, 0.24);
                self.points[arm + 3] += vec3(-0.12, 0.06 * kick, 0.18 + 0.12 * kick);
            }
            self.last = self.points;
            return;
        }
        let mut obstacles = vec![];
        for (j, q) in players.iter().chain([Body::at(hammer)].iter()).enumerate() {
            let d = q.pos - p.pos;
            if j == id || Some(j) == p.owner || !q.free() || d.length() > 1.8 {
                continue;
            }
            obstacles.push((
                vec3(d.perp_dot(p.dir), q.y + 0.55 - p.y, d.dot(p.dir)) / 0.48,
                if j == players.len() { 0.74 } else { 0.86 },
            ))
        }
        self.age += 1;
        let pts = &mut self.points;
        for (v, last) in pts.iter_mut().zip(&mut self.last) {
            let vel = (*v - *last) * 0.973;
            *last = *v;
            *v += vel;
            v.y -= 0.012
        }
        for _ in 0..8 {
            pts[1] = pts[1].lerp(Vec3::Y, 0.14);
            let mut link = |a: usize, b: usize, k: f32| {
                let d = pts[b] - pts[a];
                let off = d * (0.5 * k * (1. - REST[a].distance(REST[b]) / d.length().max(0.0001)));
                pts[a] += off;
                pts[b] -= off;
            };
            link(0, 1, 1.);
            link(1, 2, 1.);
            link(0, 2, 0.36);
            link(3, 7, 1.);
            link(6, 10, 0.18);
            for i in [3, 7] {
                link(0, i, 1.);
                link(1, i, 1.);
                link(2, i, 0.45);
                link(i, i + 1, 1.);
                link(i + 1, i + 2, 1.);
                link(i, i + 2, 0.3);
                link(0, i + 3, 1.);
                link(1, i + 3, 0.28);
                link(i, i + 3, 0.4)
            }
            for (i, v) in pts.iter_mut().enumerate() {
                for &(center, r) in &obstacles {
                    let d = *v - center;
                    let gap = R[i] + r - d.length();
                    if gap > 0. {
                        *v += d.normalize_or_zero() * (0.27 * gap)
                    }
                }
                if p.y < traps::FALLING {
                    continue;
                }
                let min = R[i] - p.y / 0.48;
                if v.y < min {
                    let old = &mut self.last[i];
                    v.y = min;
                    old.y = min - (old.y - min).max(0.) * 0.28;
                    old.x += (v.x - old.x) * 0.25;
                    old.z += (v.z - old.z) * 0.25
                }
            }
        }
    }
}
