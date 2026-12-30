use super::*;
// What a player can carry. Zero means empty hands.
pub const GLOVE: u8 = 1;
pub const PEEL: u8 = 2;
pub const BOOTS: u8 = 3;
const REACH: u32 = 12;
const PACE: f32 = 0.42;
pub const BOOST: u32 = 180;

#[derive(Clone, Copy)]
pub struct Gift {
    spot: usize,
    kind: u8,
    wait: u32,
}
pub struct Shot {
    from: Vec2,
    pos: Vec2,
    dir: Vec2,
    owner: usize,
    age: u32,
}
pub struct Peel {
    pos: Vec2,
    owner: usize,
    age: u32,
}
pub struct Powers {
    pub gifts: [Gift; 2],
    pub shots: Vec<Shot>,
    pub peels: Vec<Peel>,
}
impl Default for Powers {
    fn default() -> Self {
        let gift = |spot, wait| Gift {
            spot,
            kind: 0,
            wait,
        };
        Self {
            gifts: [gift(0, 150), gift(1, 330)],
            shots: vec![],
            peels: vec![],
        }
    }
}
impl Game {
    pub(super) fn powers(&mut self) {
        self.offer_gifts();
        self.fly();
        self.slip();
    }
    fn offer_gifts(&mut self) {
        for g in 0..self.powers.gifts.len() {
            let other = self.powers.gifts[1 - g].spot;
            let gift = &mut self.powers.gifts[g];
            if gift.kind == 0 {
                gift.wait = gift.wait.saturating_sub(1);
                if gift.wait > 0 {
                    continue;
                }
                let noise = (self.time + 1).wrapping_mul(2654435761) ^ (self.seed + 7 * g as u32);
                let spots = self.map.gifts.len();
                gift.spot = noise as usize / 64 % spots;
                if gift.spot == other {
                    gift.spot = (gift.spot + 1) % spots
                }
                gift.kind = (noise >> 20) as u8 % 3 + 1;
            }
            let (pos, kind) = (self.map.gifts[gift.spot], gift.kind);
            let taker = self.b[..self.n].iter_mut().find(|p| {
                p.free()
                    && p.power == 0
                    && p.stun == 0
                    && p.pos.distance(pos) < 0.85
                    && p.y - self.map.ground(pos) < 1.1
            });
            if let Some(p) = taker {
                p.power = kind;
                *gift = Gift {
                    kind: 0,
                    wait: 270,
                    ..*gift
                }
            }
        }
    }
    pub(super) fn use_power(&mut self, i: usize) {
        let p = &mut self.b[i];
        match std::mem::take(&mut p.power) {
            GLOVE => {
                p.pose = 18;
                p.action = "punch";
                p.cd = 24;
                self.powers.shots.push(Shot {
                    from: p.pos,
                    pos: p.pos + p.dir * 0.6,
                    dir: p.dir,
                    owner: i,
                    age: 0,
                })
            }
            PEEL => {
                let behind = if p.v.length() > 1. {
                    p.v.normalize()
                } else {
                    p.dir
                };
                let pos = p.pos - behind * 0.95;
                self.powers.peels.push(Peel {
                    pos,
                    owner: i,
                    age: 0,
                });
                if self.powers.peels.len() > 6 {
                    self.powers.peels.remove(0);
                }
            }
            BOOTS => p.boost = BOOST,
            _ => {}
        }
    }
    fn fly(&mut self) {
        let mut shots = std::mem::take(&mut self.powers.shots);
        for s in &mut shots {
            s.age += 1;
            if s.age > REACH {
                continue;
            }
            s.pos += s.dir * PACE;
            let height = self.b[s.owner].y;
            let struck = (0..self.n).find(|&j| {
                let q = self.b[j];
                j != s.owner
                    && q.free()
                    && q.immune == 0
                    && (q.y - height).abs() < 1.2
                    && q.pos.distance(s.pos) < 0.85
            });
            if let Some(j) = struck {
                self.hit(j, Some(s.owner), s.dir, 13.);
                // The spring snaps back from wherever it landed.
                s.age = REACH
            }
        }
        shots.retain(|s| s.age < REACH + 10);
        self.powers.shots = shots;
    }
    fn slip(&mut self) {
        let mut peels = std::mem::take(&mut self.powers.peels);
        peels.retain_mut(|peel| {
            peel.age += 1;
            let victim = (0..self.n).find(|&j| {
                let q = self.b[j];
                q.free()
                    && q.immune == 0
                    && q.stun == 0
                    && q.y < 0.1
                    // Whoever dropped it gets a moment to walk away.
                    && (j != peel.owner || peel.age > 60)
                    && q.pos.distance(peel.pos) < 0.6
            });
            if let Some(j) = victim {
                let q = self.b[j];
                let slide = if q.v.length() > 1. { q.v } else { q.dir };
                self.hit(j, Some(peel.owner), slide, 7.);
                self.log(format!("{} terpeleset!", self.name(j)), 2);
            }
            victim.is_none() && peel.age < 1500
        });
        self.powers.peels = peels;
    }
    // How bots go shopping and when they spend what they bought.
    pub(super) fn tactics(&self, i: usize, mut k: Input) -> Input {
        let p = self.b[i];
        if !p.free() || p.held.is_some() {
            return k;
        }
        let carrier = self.b[self.n + PROPS].owner;
        let foes = || (0..self.n).filter(|&j| j != i && self.b[j].free());
        let near = |r: f32| foes().any(|j| self.b[j].pos.distance(p.pos) < r);
        let dir = vec2(k.x as f32, k.z as f32).normalize_or_zero();
        let clear = |d: f32| {
            let ahead = p.pos + dir * d;
            ahead.x.abs() < self.radius() - 1. && ahead.y.abs() < 5.
        };
        match p.power {
            0 if carrier != Some(i) && !near(1.6) => {
                let gift = self.powers.gifts.iter().filter(|g| g.kind > 0);
                let goal = gift
                    .map(|g| self.map.gifts[g.spot])
                    .filter(|g| g.distance(p.pos) < 4.5)
                    .min_by(|a, b| a.distance(p.pos).total_cmp(&b.distance(p.pos)));
                if let Some(goal) = goal {
                    let way = (goal - p.pos).normalize_or_zero() * 100.;
                    k.x = way.x as i8;
                    k.z = way.y as i8;
                }
            }
            GLOVE => {
                k.use_item = foes().any(|j| {
                    let d = self.b[j].pos - p.pos;
                    self.b[j].immune == 0
                        && (1.5..4.6).contains(&d.length())
                        && d.normalize().dot(dir) > 0.97
                })
            }
            PEEL => {
                let chased = foes().any(|j| {
                    let d = self.b[j].pos - p.pos;
                    d.length() < 3.2 && d.dot(dir) < 0.
                });
                k.use_item = chased && (carrier == Some(i) || self.time.is_multiple_of(90))
            }
            BOOTS => {
                let crown = self.b[self.n + PROPS].pos.distance(p.pos);
                let hurry = if carrier == Some(i) {
                    near(2.6)
                } else {
                    crown > 5.
                };
                k.use_item = hurry && clear(5.)
            }
            _ => {}
        }
        k
    }
    pub(super) fn peel_near(&self, pos: Vec2) -> bool {
        self.powers.peels.iter().any(|p| p.pos.distance(pos) < 0.9)
    }
    pub(super) fn powers_json(&self) -> Value {
        let at = |p: Vec2| json!({"x":p.x,"y":self.map.ground(p),"z":p.y});
        let gifts: Vec<_> = self
            .powers
            .gifts
            .iter()
            .map(|g| {
                let mut v = at(self.map.gifts[g.spot]);
                v["kind"] = g.kind.into();
                v
            })
            .collect();
        let peels: Vec<_> = self.powers.peels.iter().map(|p| at(p.pos)).collect();
        let shots: Vec<_> = self
            .powers
            .shots
            .iter()
            .map(|s| {
                // Out for the reach, then drawn back to the fist.
                let back = s.age.saturating_sub(REACH) as f32 / 10.;
                let tip = s.pos.lerp(s.from, back);
                json!({"x":tip.x,"z":tip.y,"fromX":s.from.x,"fromZ":s.from.y,"y":self.b[s.owner].y,"owner":s.owner})
            })
            .collect();
        json!({"gifts":gifts,"peels":peels,"shots":shots})
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn use_it() -> Input {
        Input {
            use_item: true,
            aim: [100, 0],
            ..Default::default()
        }
    }
    fn arena(kind: u8, victim: Vec2) -> Game {
        let mut g = Game::room(&[0, 1], 0);
        g.b[0] = Body::at(vec2(-2., -1.2));
        g.b[0].power = kind;
        g.b[1] = Body::at(victim);
        g
    }
    #[test]
    fn gift_is_taken_once_and_comes_back() {
        let mut g = Game::room(&[0, 1], 0);
        while g.powers.gifts[0].kind == 0 {
            g.tick(&[]);
            assert!(g.time < 200);
        }
        let gift = g.powers.gifts[0];
        g.b[0].pos = g.map.gifts[gift.spot];
        g.tick(&[]);
        assert_eq!(g.b[0].power, gift.kind);
        assert_eq!(g.powers.gifts[0].kind, 0);
        g.b[0].pos = vec2(0., 3.);
        for _ in 0..280 {
            g.tick(&[])
        }
        assert!(g.powers.gifts[0].kind > 0);
    }
    #[test]
    fn glove_reaches_far_but_only_ahead() {
        for (victim, struck) in [(vec2(2., -1.2), true), (vec2(-2., -5.), false)] {
            let mut g = arena(GLOVE, victim);
            g.tick(&[use_it()]);
            assert_eq!(g.b[0].power, 0);
            for _ in 0..25 {
                g.tick(&[])
            }
            assert_eq!(g.b[0].hits, struck as u32);
            assert!(g.powers.shots.is_empty());
        }
    }
    #[test]
    fn peel_spares_its_owner_at_first_and_trips_a_chaser() {
        let mut g = arena(PEEL, vec2(-7., -1.2));
        g.tick(&[use_it()]);
        for _ in 0..30 {
            g.tick(&[]);
            assert_eq!(g.b[0].stun, 0);
        }
        let run = Input {
            x: 100,
            run: true,
            ..Default::default()
        };
        for _ in 0..70 {
            g.tick(&[Input::default(), run])
        }
        assert!(g.powers.peels.is_empty());
        assert_eq!(g.b[0].hits, 1);
        assert!(g.event.1.contains("terpeleset"));
    }
    #[test]
    fn boots_are_fast_and_turn_badly() {
        let run = Input {
            x: 100,
            run: true,
            ..Default::default()
        };
        let mut g = arena(BOOTS, vec2(0., -5.));
        g.b[0].pos.x = -8.;
        g.tick(&[use_it()]);
        for _ in 0..60 {
            g.tick(&[run])
        }
        assert!(g.b[0].v.x > 6.5);
        for _ in 0..7 {
            g.tick(&[Input { x: -100, ..run }])
        }
        assert!(g.b[0].v.x > 0., "still sliding the old way");
    }
}
