mod ai;
mod doll;
mod layout;
mod power;
mod traps;
use doll::Doll;
use glam::{Vec2, vec2};
use layout::Layout;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
// One player per character. Same order as web/cast.mjs.
pub const CAST: [&str; 4] = ["Bumpo", "Mimi", "Boba", "Piko"];
// Presses needed to break free, and the ticks a carrier needs before throwing.
// Loose things to lift and throw. The crown comes right after them.
const PROPS: usize = 1;
// The last ten seconds: the floor shrinks and the crown pays double.
const FINALE: u32 = 600;
pub const KICKS: u32 = 4;
const SWING: u32 = 24;
#[derive(Clone, Copy, Serialize, Deserialize, Default)]
pub struct Profile {
    kind: usize,
    weights: [f32; 5],
}
impl Profile {
    fn new(i: usize, seed: u32) -> Self {
        let kind = (i + 4 + seed as usize * 2) % 5;
        let mut weights = [0.14; 5];
        weights[kind] = 0.95;
        Self { kind, weights }
    }
}
#[derive(Clone, Copy, Deserialize, Default)]
#[serde(default)]
pub struct Input {
    pub x: i8,
    pub z: i8,
    pub aim: [i8; 2],
    pub run: bool,
    pub grab: bool,
    pub jump: bool,
    pub dive: bool,
    pub slap: bool,
    pub release: bool,
    #[serde(rename = "use")]
    pub use_item: bool,
}
impl Input {
    pub fn merge(&mut self, k: Self) {
        if !self.slap && !self.release {
            self.aim = k.aim;
        }
        self.x = k.x;
        self.z = k.z;
        self.run = k.run;
        self.grab = k.grab;
        self.jump |= k.jump;
        self.dive |= k.dive;
        self.slap |= k.slap;
        self.release |= k.release;
        self.use_item |= k.use_item;
    }
    pub fn consume(&mut self) -> Self {
        let k = *self;
        self.jump = false;
        self.dive = false;
        self.slap = false;
        self.release = false;
        self.use_item = false;
        k
    }
}
#[derive(Clone, Copy, Default)]
struct Body {
    pos: Vec2,
    v: Vec2,
    y: f32,
    vy: f32,
    dir: Vec2,
    out: u32,
    owner: Option<usize>,
    held: Option<usize>,
    lifting_prop: bool,
    source: Option<usize>,
    flight: u32,
    cd: u32,
    stun: u32,
    immune: u32,
    // Cannot be picked up again for a moment after a throw or an escape.
    grace: u32,
    power: u8,
    boost: u32,
    struggle: u32,
    letting_go: bool,
    pose: u32,
    action: &'static str,
    hold: u32,
    dive: u32,
    score: u32,
    hits: u32,
    throws: u32,
    revenge: u32,
    anger: [f32; 6],
    bot: Option<Profile>,
    route: Vec2,
    rethink: u32,
    aimed_slap: bool,
}
impl Body {
    fn at(pos: Vec2) -> Self {
        Self {
            pos,
            dir: Vec2::NEG_Y,
            ..Self::default()
        }
    }
    fn free(self) -> bool {
        self.out == 0 && self.owner.is_none()
    }
}
pub struct Game {
    pub time: u32,
    pub end: u32,
    n: usize,
    seed: u32,
    cast: Vec<u8>,
    b: Vec<Body>,
    lock: u32,
    punch: u32,
    lids: traps::Lids,
    powers: power::Powers,
    trigger: Option<usize>,
    map: Layout,
    // When, what, who and to whom. The web turns it into a sentence.
    event: (u32, &'static str, usize, usize),
    best: u32,
    highlight: u32,
    impact: Value,
    dolls: Vec<Option<Doll>>,
}
impl Game {
    pub fn room(cast: &[u8], seed: u32) -> Self {
        assert!((2..=CAST.len()).contains(&cast.len()));
        Self::new(cast.to_vec(), seed % 10000, true)
    }
    // Bots take the characters after the one the player chose.
    pub fn solo(bots: usize, seed: u32, chosen: u8) -> Self {
        let cast = (0..=bots.min(CAST.len() - 1))
            .map(|i| ((chosen as usize + i) % CAST.len()) as u8)
            .collect();
        Self::new(cast, seed % 10000, false)
    }
    fn new(cast: Vec<u8>, seed: u32, online: bool) -> Self {
        let n = cast.len();
        let map = Layout::new(seed, n);
        let mut b = vec![];
        for i in 0..n {
            let mut p = Body::at(layout::start(i, n));
            p.immune = 75;
            if !online && i > 0 {
                p.bot = Some(Profile::new(i, seed));
            }
            b.push(p)
        }
        b.extend(map.homes.map(Body::at));
        b.push(Body::at(Vec2::ZERO));
        Self {
            time: 0,
            end: 3600,
            n,
            seed,
            cast,
            b,
            lock: 0,
            punch: 0,
            lids: Default::default(),
            powers: Default::default(),
            trigger: None,
            map,
            event: Default::default(),
            best: 0,
            highlight: 0,
            impact: Value::Null,
            dolls: (0..n).map(|_| None).collect(),
        }
    }
    // A bot plays on for someone who left, until they come back.
    pub fn hand_over(&mut self, i: usize, gone: bool) {
        if i < self.n && self.b[i].bot.is_some() != gone {
            self.b[i].bot = gone.then(|| Profile::new(i, self.seed));
            self.log(if gone { "leave" } else { "back" }, i, i, 0);
        }
    }
    pub fn over(&self) -> bool {
        self.time >= self.end
    }
    fn name(&self, i: usize) -> &'static str {
        // Rows also cover the props and the crown, which have no name.
        self.cast.get(i).map_or("", |&c| CAST[c as usize])
    }
    fn log(&mut self, what: &'static str, i: usize, j: usize, value: u32) {
        self.event = (self.time, what, i, j);
        if value >= self.best {
            self.highlight = self.time;
            self.best = value
        }
    }
    fn angle(&self) -> f32 {
        self.time as f32 * 0.048 + self.seed as f32
    }
    fn hammer(&self) -> Vec2 {
        self.map.pivot + Vec2::from_angle(self.angle()) * 1.48
    }
    fn wind(&self) -> bool {
        (self.time + self.seed * 60) % 300 < 108
    }
    // 45 ticks of warning, 12 to strike and 24 to retract. Cooldown includes motion.
    fn glove(&self) -> f32 {
        let t = 300 - self.punch;
        let k = match t {
            45..=57 => (t - 45) as f32 / 12.,
            58..=81 => (81 - t) as f32 / 24.,
            _ => 0.,
        };
        self.radius() + 0.54 - k * k * (self.radius() - 0.52)
    }
    fn punch_lane(&mut self) {
        self.punch = self.punch.saturating_sub(1);
        if self.punch == 0 {
            let button = self.map.button;
            let target = (0..self.n + PROPS).find(|&i| {
                let p = self.b[i];
                p.free() && p.y < 0.2 && p.pos.distance(button) < 0.64
            });
            if let Some(i) = target.filter(|&i| i < self.n || self.b[i].flight > 0) {
                self.trigger = if i < self.n {
                    Some(i)
                } else {
                    self.b[i].source
                };
                self.punch = 300;
                self.log("glove", 0, 0, 3);
            }
        }
        if (243..=255).contains(&self.punch) {
            for j in 0..self.n + PROPS {
                let p = self.b[j];
                if !p.free()
                    || p.y > 0.76
                    || (p.pos.y + 0.45).abs() > 1.02
                    || (p.pos.x.abs() - self.glove()).abs() > 1.25
                {
                    continue;
                }
                let dir = vec2(-p.pos.x.signum(), 0.22);
                if j < self.n {
                    self.hit(j, self.trigger, dir, 13.)
                } else if p.flight == 0 {
                    let q = &mut self.b[j];
                    q.v = dir * 11.;
                    q.vy = 3.;
                    q.flight = 32;
                    q.source = self.trigger
                }
            }
        }
    }
    fn radius(&self) -> f32 {
        10. - FINALE.saturating_sub(self.end - self.time) as f32 / 200.
    }
    fn release(&mut self, i: usize, launch: bool) {
        let Some(j) = self.b[i].held.take() else {
            return;
        };
        let dir = self.b[i].dir;
        let ball = j >= self.n;
        let q = &mut self.b[j];
        q.owner = None;
        q.y = q.y.max(0.85);
        if launch {
            q.v = dir * if ball { 16. } else { 11. };
            q.vy = if ball { 1. } else { 4. };
            q.source = Some(i);
            q.flight = 40;
            if j < self.n {
                q.stun = 26;
                q.grace = 90;
                self.dolls[j] = Some(Doll::new(q, self.dolls[j].as_ref()))
            }
            let p = &mut self.b[i];
            p.throws += 1;
            p.pose = 18;
            p.action = "throw";
        }
    }
    // Enough kicks and the victim pops free while the carrier topples over.
    fn wriggle(&mut self, j: usize) {
        self.b[j].struggle += 1;
        if self.b[j].struggle < KICKS {
            return;
        }
        let Some(i) = self.b[j].owner else { return };
        self.release(i, false);
        let dir = self.b[i].dir;
        let q = &mut self.b[j];
        q.v = dir * 4.;
        q.vy = 4.5;
        q.grace = 90;
        q.immune = 30;
        let p = &mut self.b[i];
        p.stun = 20;
        p.cd = 40;
        p.pose = 0;
        p.v = dir * -3.;
        self.dolls[i] = Some(Doll::new(p, self.dolls[i].as_ref()));
        self.log("escape", j, i, 3)
    }
    fn hit(&mut self, j: usize, source: Option<usize>, direction: Vec2, power: f32) {
        if !self.b[j].free() || self.b[j].immune > 0 {
            return;
        }
        self.release(j, false);
        let dir = direction.normalize_or_zero();
        let q = &mut self.b[j];
        q.v = dir * power;
        q.vy = 4.;
        q.stun = 26;
        q.immune = 54;
        q.flight = 0;
        q.dive = 0;
        q.pose = 0;
        self.dolls[j] = Some(Doll::new(q, self.dolls[j].as_ref()));
        let at = q.pos;
        self.impact = json!({"time":self.time,"x":at.x,"y":q.y+0.86,"z":at.y,"power":power});
        let c = self.n + PROPS;
        if self.b[c].owner == Some(j) {
            self.b[c] = Body {
                y: 1.,
                vy: 4.,
                v: dir * 5.,
                ..Body::at(at)
            };
            self.lock = 12
        }
        if let Some(i) = source.filter(|&i| i != j) {
            self.b[i].hits += 1;
            self.b[j].anger[i] = 1.;
            let revenge = self.b[i].anger[j] > 0.25;
            if revenge {
                self.b[i].revenge += 1;
                self.b[i].anger[j] = 0.;
            }
            self.log(
                if revenge { "payback" } else { "tease" },
                i,
                j,
                if revenge { 4 } else { 2 },
            )
        } else {
            self.log("flung", j, j, 1)
        }
    }
    // Score a short sprint against predicted pursuit. Commit to the landing
    // point between decisions so a moving opponent cannot cause frame jitter.
    fn escape(&self, i: usize, kind: usize) -> Vec2 {
        let p = self.b[i];
        let mut best = f32::NEG_INFINITY;
        let mut goal = p.pos;
        let mut noise = (self.time + 1).wrapping_mul(2654435761) ^ self.seed ^ (i as u32 * 137);
        for step in 0..16 {
            noise = noise.wrapping_mul(1664525).wrapping_add(1013904223);
            let d = Vec2::from_angle(step as f32 * std::f32::consts::TAU / 16.);
            let end = p.pos + d * (2.5 + (noise % 17) as f32 * 0.1);
            let limit = vec2(self.radius() - 1.1, 5.);
            if end.abs().cmpgt(limit).any() {
                continue;
            }
            let mid = (p.pos + end) * 0.5;
            let mut space = 7f32;
            for (j, q) in self.b[..self.n].iter().enumerate() {
                if i == j || !q.free() || q.stun > 12 {
                    continue;
                }
                space = space
                    .min(end.distance(q.pos + q.v * 0.42))
                    .min(mid.distance(q.pos + q.v * 0.2) + 1.3);
            }
            let mut score = space + (noise >> 16) as f32 / 65536. * 1.65;
            score += d.dot(p.v.normalize_or_zero()) * 0.35;
            for point in [mid, end] {
                if point.distance(self.map.pivot) < 2.1 || point.distance(self.map.fan) < 1.9 {
                    score -= 3.;
                }
                if self.punch > 240 && (point.y + 0.45).abs() < 1.4 {
                    score -= 5.;
                }
                if self.danger(point) {
                    score -= 5.;
                }
                if point.distance(self.map.pad) < 1. {
                    score += if kind == 2 { 1.2 } else { -2. };
                }
            }
            if kind == 4 && self.punch == 0 {
                score += 2. / (0.5 + end.distance(self.map.button));
            }
            if score > best {
                best = score;
                goal = end;
            }
        }
        if goal == p.pos { Vec2::ZERO } else { goal }
    }
    fn think(&self, i: usize, profile: Profile) -> (Input, Option<usize>) {
        let p = self.b[i];
        let c = self.n + PROPS;
        let carrier = self.b[c].owner;
        let mut best = f32::NEG_INFINITY;
        let mut mode = 0;
        let mut target = c;
        let others = || (0..self.n).filter(|&j| j != i && self.b[j].free());
        let mut offer = |k: usize, j: usize| {
            let score = ai::priority(
                k as u32,
                if k == 0 { 0. } else { profile.weights[k - 1] },
                p.pos.distance(self.b[j].pos),
                p.anger.get(j).copied().unwrap_or(0.),
                carrier == Some(j),
                self.end - self.time < FINALE,
            );
            if score > best {
                best = score;
                mode = k;
                target = j
            }
        };
        offer(0, carrier.unwrap_or(c));
        for j in others() {
            if self.b[j].grace == 0 {
                offer(2, j)
            }
            offer(4, j);
            if carrier == Some(j) {
                offer(3, j)
            }
            if profile.weights[4] > 0.35 {
                offer(5, j)
            }
        }
        if p.cd == 0 {
            for (j, item) in self.b.iter().enumerate().take(c).skip(self.n) {
                if item.free() && item.flight == 0 {
                    offer(1, j)
                }
            }
        }
        if mode == 5 {
            mode = 2
        }
        let mut goal = self.b[target].pos;
        if let Some(j) = p.held {
            mode = 5;
            goal = if j < self.n {
                if profile.weights[4] > 0.35 {
                    self.map.fan
                } else {
                    self.hammer()
                }
            } else {
                others()
                    .min_by_key(|&k| {
                        (
                            Some(k) != carrier,
                            (p.pos.distance(self.b[k].pos) * 100.) as u32,
                        )
                    })
                    .map(|k| self.b[k].pos)
                    .unwrap_or(self.map.fan)
            }
        } else if carrier == Some(i) {
            goal = p.route;
            mode = 6;
            if p.cd == 0
                && let Some(j) = others()
                    .find(|&j| self.b[j].immune == 0 && p.pos.distance(self.b[j].pos) < 1.35)
            {
                goal = self.b[j].pos;
                target = j;
                mode = 4
            }
        } else if profile.weights[4] > 0.5 && target < self.n && p.pos.distance(goal) < 1.4 {
            mode = 2
        }
        let d = p.pos.distance(goal);
        let dir = (goal - p.pos).normalize_or_zero();
        (
            Input {
                x: (dir.x * 100.) as i8,
                z: (dir.y * 100.) as i8,
                run: true,
                grab: matches!(mode, 1 | 2),
                release: mode == 5 && p.hold >= if p.lifting_prop { 16 } else { 48 },
                slap: target < self.n && d < 1.48 && !matches!(mode, 2 | 5 | 6),
                dive: mode == 3 && d > 1.6 && d < 2.8,
                jump: p.pos.distance(self.hammer()) < 1.2 && profile.weights[4] > 0.25,
                ..Default::default()
            },
            Some(target),
        )
    }
    fn act(&mut self, i: usize, k: Input, target: Option<usize>) {
        if k.jump && self.b[i].owner.is_some() {
            self.wriggle(i);
            return;
        }
        let (map, lids) = (self.map, self.lids);
        let p = &mut self.b[i];
        if !p.free() || p.stun + p.flight > 0 {
            return;
        }
        let dir = vec2(k.x as f32, k.z as f32).normalize_or_zero();
        let aim = vec2(k.aim[0] as f32, k.aim[1] as f32).normalize_or_zero();
        let facing = if aim != Vec2::ZERO { aim } else { dir };
        if facing != Vec2::ZERO
            && !(p.action == "slap" && p.pose >= 13 && p.aimed_slap && p.held.is_none())
        {
            p.dir = facing;
        }
        if k.use_item && p.power > 0 && p.held.is_none() {
            self.use_power(i)
        }
        let p = &mut self.b[i];
        let speed = if k.run { 5.5 } else { 3.9 } * if p.held.is_some() { 0.76 } else { 1. };
        if p.boost > 0 {
            // Boots only know forward, and take their time to turn.
            let heading = if dir != Vec2::ZERO { dir } else { p.dir };
            p.v = p.v.lerp(heading * 9.4, 0.055)
        } else {
            p.v = p.v.lerp(dir * speed, 0.28)
        }
        if k.jump && p.y <= traps::floor(&map, lids, p.y, p.pos) + 0.001 {
            p.vy = 7.
        }
        if k.dive && p.cd == 0 {
            p.v = if dir != Vec2::ZERO { dir } else { p.dir } * 13.;
            p.vy = 2.;
            p.dive = 14;
            p.cd = 44;
            p.stun = 14
        }
        if p.held.is_some() {
            p.hold += 1;
            p.letting_go |= k.release;
            // A person takes a moment to swing, which is the time to kick.
            if (p.letting_go && (p.lifting_prop || p.hold >= SWING)) || p.hold > 75 {
                self.release(i, true)
            }
            return;
        }
        if p.cd > 0 {
            return;
        }
        let p = *p;
        let closest = |start: usize, end: usize| {
            (start..end)
                .filter(|&j| {
                    let q = self.b[j];
                    j != i
                        && q.free()
                        && q.flight == 0
                        && p.pos.distance(q.pos) < 1.55
                        && (p.y - q.y).abs() < 1.25
                        && (k.slap || target.is_none() || target == Some(j))
                })
                .min_by_key(|&j| (p.pos.distance(self.b[j].pos) * 1000.) as u32)
        };
        let enemy = closest(0, self.n);
        if k.slap {
            self.b[i].cd = 24;
            self.b[i].pose = 18;
            self.b[i].action = "slap";
            self.b[i].aimed_slap = aim != Vec2::ZERO;
            if let Some(j) = enemy.filter(|_| aim == Vec2::ZERO) {
                self.b[i].dir = (self.b[j].pos - p.pos).normalize_or_zero()
            }
        } else if k.grab {
            let item = closest(self.n, self.n + PROPS);
            let Some(j) = enemy.or(item) else {
                return;
            };
            if self.b[j].immune + self.b[j].grace > 0 || self.b[j].held.is_some() {
                return;
            }
            let c = self.n + PROPS;
            if self.b[c].owner == Some(j) {
                self.b[c] = Body {
                    y: 1.,
                    vy: 3.,
                    ..Body::at(self.b[j].pos)
                };
                self.lock = 14
            }
            self.b[i].held = Some(j);
            self.b[i].lifting_prop = j >= self.n;
            self.b[j].owner = Some(i);
            self.b[i].hold = 0;
            self.b[i].letting_go = false;
            self.b[j].struggle = 0;
            self.b[i].cd = 15;
            if k.release {
                self.release(i, true)
            } else if j < self.n {
                self.b[j].anger[i] = 1.;
                self.log("lift", i, j, 3)
            }
        }
    }
    pub fn tick(&mut self, inputs: &[Input]) {
        if self.time >= self.end {
            return;
        }
        self.time += 1;
        self.punch_lane();
        self.trapdoors();
        self.powers();
        self.lock = self.lock.saturating_sub(1);
        let c = self.n + PROPS;
        for i in 0..self.n {
            let p = &mut self.b[i];
            for v in [
                &mut p.stun,
                &mut p.immune,
                &mut p.grace,
                &mut p.boost,
                &mut p.pose,
                &mut p.cd,
                &mut p.dive,
            ] {
                *v = v.saturating_sub(1)
            }
            for a in &mut p.anger {
                *a = (*a - 0.003).max(0.)
            }
            let (k, t) = if let Some(profile) = p.bot {
                if self.b[self.n + PROPS].owner == Some(i) {
                    let runner = self.b[i];
                    if self.time >= runner.rethink || runner.pos.distance(runner.route) < 0.6 {
                        self.b[i].route = self.escape(i, profile.kind);
                        self.b[i].rethink = self.time + 24 + (self.time * 13 + i as u32 * 7) % 18;
                    }
                } else {
                    self.b[i].rethink = 0;
                }
                let (mut k, target) = self.think(i, profile);
                if self.b[i].owner.is_some() {
                    k.jump = (self.time + i as u32 * 5).is_multiple_of(14)
                }
                (self.sidestep(i, self.tactics(i, k)), target)
            } else {
                (inputs.get(i).copied().unwrap_or_default(), None)
            };
            self.act(i, k, t);
        }
        for i in 0..self.n {
            let p = self.b[i];
            if !p.free() || p.stun > 0 || p.action != "slap" || p.pose != 13 {
                continue;
            }
            if let Some(j) = (0..self.n)
                .filter(|&j| {
                    let q = self.b[j];
                    let d = q.pos - p.pos;
                    i != j
                        && q.free()
                        && q.immune == 0
                        && (p.y - q.y).abs() < 1.25
                        && d.length() < 1.59
                        && d.dot(p.dir) > if p.aimed_slap { 0.64 * d.length() } else { 0. }
                })
                .min_by_key(|&j| (p.pos.distance(self.b[j].pos) * 1000.) as u32)
            {
                self.hit(
                    j,
                    Some(i),
                    if p.aimed_slap {
                        p.dir
                    } else {
                        self.b[j].pos - p.pos
                    },
                    9.,
                );
            }
        }
        let (map, lids) = (self.map, self.lids);
        let roller = traps::roller(self.time, self.seed);
        for i in 0..=c {
            let p = &mut self.b[i];
            if p.out > 0 {
                p.out -= 1;
                if p.out == 0 {
                    if i < self.n {
                        p.pos = vec2(0., 3.);
                        p.immune = 55
                    } else {
                        p.pos = self.map.homes[i - self.n]
                    }
                }
                continue;
            }
            if p.owner.is_some() {
                continue;
            }
            p.flight = p.flight.saturating_sub(1);
            // The crown is the point of the game, so it never drops out of reach.
            // Judge by the height before the move: a hard landing dips below the deck.
            let height = p.y;
            let floor = |p: &Body| {
                if i == c {
                    map.ground(p.pos)
                } else {
                    traps::floor(&map, lids, height, p.pos)
                }
            };
            let grounded = p.y <= floor(p) + 0.001 && p.vy <= 0.;
            p.pos += p.v / 60.;
            if p.y < traps::FALLING {
                p.pos = traps::shaft(&map, p.pos)
            }
            p.vy -= 19. / 60.;
            p.y += p.vy / 60.;
            let floor = floor(p);
            if grounded || p.y <= floor {
                p.y = floor;
                p.vy = 0.;
                if p.flight == 0 {
                    p.v *= if p.boost > 0 { 0.985 } else { 0.89 }
                }
            }
            if i == c {
                p.pos = p.pos.clamp(vec2(-4., -3.), vec2(4., 3.));
                continue;
            }
            let p = *p;
            if p.y < -3. && i < self.n {
                self.log("fall", i, i, 2)
            }
            if p.pos.x.abs() > self.radius() + 0.3 || p.pos.y.abs() > 6.4 || p.y < -3. {
                if self.b[c].owner == Some(i) {
                    self.b[c] = Body::default();
                    self.lock = 15
                }
                self.release(i, false);
                let q = &mut self.b[i];
                q.pos = Vec2::ZERO;
                q.v = Vec2::ZERO;
                q.y = 0.;
                q.vy = 0.;
                q.flight = 0;
                q.power = 0;
                q.boost = 0;
                q.out = 120;
                continue;
            }
            if p.flight + p.dive > 0 {
                let src = if p.flight > 0 { p.source } else { Some(i) };
                if let Some(j) = (0..self.n).find(|&j| {
                    let q = self.b[j];
                    j != i
                        && Some(j) != src
                        && q.free()
                        && q.immune == 0
                        && p.pos.distance(q.pos) < 0.92
                        && (p.y - q.y).abs() < 1.48
                }) {
                    self.hit(j, src, p.v, if i >= self.n { 14. } else { 10. });
                    self.b[i].flight = 0;
                    self.b[i].dive = 0;
                    self.b[i].v *= -0.2;
                }
            }
            if let Some(r) = roller.filter(|r| {
                !r.warning && p.pos.distance(r.pos) < 1.15 && p.y < map.ground(p.pos) + 1.5
            }) {
                let away = vec2(r.dir, 0.25 * r.pos.y.signum());
                if i < self.n {
                    self.hit(i, None, away, 12.)
                } else if p.flight == 0 {
                    let q = &mut self.b[i];
                    q.v = away * 11.;
                    q.vy = 3.;
                    q.flight = 32;
                    q.source = None
                }
            }
            if i >= self.n {
                continue;
            }
            if p.y == 0. && p.pos.distance(self.map.pad) < 0.94 {
                self.b[i].vy = 10.;
            }
            if p.y < 0.85 && p.pos.distance(self.hammer()) < 0.83 {
                self.hit(i, None, p.pos - self.map.pivot, 10.)
            }
            if self.wind() && p.pos.distance(self.map.fan) < 1.6 {
                self.hit(i, None, vec2(-self.map.fan.x, 0.), 14.)
            }
            for j in 0..i {
                let q = self.b[j];
                if !q.free() || (p.y - q.y).abs() >= 1. {
                    continue;
                }
                let d = self.b[i].pos - q.pos;
                if d.length() < 0.85 {
                    let off = d.try_normalize().unwrap_or(Vec2::X) * (0.85 - d.length()) / 2.;
                    self.b[i].pos += off;
                    self.b[j].pos -= off
                }
            }
        }
        if self.b[c].owner.is_none() && self.lock == 0 {
            let crown = self.b[c];
            if let Some(i) = (0..self.n)
                .filter(|&i| {
                    let p = self.b[i];
                    p.free()
                        && p.stun == 0
                        && p.pos.distance(crown.pos) < 0.9
                        && (p.y - crown.y).abs() < 1.4
                })
                .min_by_key(|&i| (self.b[i].pos.distance(crown.pos) * 1000.) as u32)
            {
                self.b[c].owner = Some(i);
                self.log("crown", i, i, 2)
            }
        }
        for j in 0..=c {
            if let Some(i) = self.b[j].owner {
                let p = self.b[i];
                let t = (p.hold as f32 / 12.).min(1.);
                let lift = t * t * (3. - 2. * t);
                let q = &mut self.b[j];
                q.pos = p.pos;
                if j == c {
                    q.y = p.y + 1.65;
                    self.b[i].score += if self.end - self.time < FINALE { 2 } else { 1 }
                } else if j < self.n {
                    // Match the local Hoist curve in bumpo_v006, scaled into arena units.
                    q.dir = p.dir;
                    q.y = p.y + 0.48 * (1.25 + 2.65 * lift);
                    q.pos += p.dir * (0.48 * (2.58 - 0.96 * lift.powi(3)));
                } else {
                    q.y = p.y + 0.48 + lift * 0.97;
                    q.pos += p.dir * (0.65 - 0.42 * lift)
                }
            }
        }
        let hammer = self.hammer();
        for i in 0..self.n {
            let p = &self.b[i];
            if p.limp() > 0 {
                self.dolls[i]
                    .get_or_insert_with(|| Doll::new(p, None))
                    .step(i, &self.b[..self.n], hammer);
            } else {
                self.dolls[i] = None
            }
        }
    }
    pub fn snapshot(&self) -> Value {
        let xy = |v: Vec2| json!({"x":v.x,"z":v.y});
        let rows: Vec<_> = self
            .b
            .iter()
            .enumerate()
            .map(|(i, p)| {
                let doll = self.dolls.get(i).and_then(Option::as_ref);
                json!([
                    p.pos.x,
                    p.y,
                    p.pos.y,
                    p.out,
                    p.dir.x,
                    p.dir.y,
                    p.stun,
                    p.pose,
                    p.v.x,
                    p.v.y,
                    p.owner.map_or(-1, |j| j as i32),
                    if p.held.is_some() {
                        "lift"
                    } else if p.pose > 0 {
                        p.action
                    } else {
                        ""
                    },
                    p.hold,
                    doll.map(|d| d.points.map(|v| v.to_array())),
                    doll.map(|d| d.age),
                    p.limp(),
                    p.score,
                    p.hits,
                    p.throws,
                    p.revenge,
                    p.anger.iter().copied().fold(0f32, f32::max),
                    self.name(i),
                    p.lifting_prop,
                    p.struggle,
                    p.power,
                    p.boost,
                    p.bot.is_some()
                ])
            })
            .collect();
        let roller = traps::roller(self.time, self.seed).map(
            |r| json!({"x":r.pos.x,"y":self.map.ground(r.pos),"z":r.pos.y,"dir":r.dir,"warning":r.warning}),
        );
        let lids: Vec<_> = self
            .map
            .lids
            .iter()
            .zip(self.lids)
            .map(|(&lid, t)| json!({"x":lid.x,"z":lid.y,"t":t}))
            .collect();
        json!({"finale":FINALE,"powers":self.powers_json(),"kicks":KICKS,"lids":lids,"roller":roller,"hill":self.map.hills(),"punch":self.punch,"glove":self.glove(),"button":xy(self.map.button),"rows":rows,"time":self.time,"end":self.end,"event":self.event,"highlight":self.highlight,"impact":self.impact,"angle":self.angle(),"wind":self.wind(),"radius":self.radius(),"pad":xy(self.map.pad),"pivot":xy(self.map.pivot),"fan":xy(self.map.fan)})
    }
}
impl Body {
    fn limp(&self) -> u32 {
        if self.out + self.dive > 0 {
            0
        } else if self.owner.is_some() {
            99
        } else {
            self.stun.max(self.flight)
        }
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;
    thread_local! {static SESSION:RefCell<(Game,Vec<u8>,[u8;4096])>=RefCell::new((Game::solo(0,1,0),vec![],[0;4096]));}
    #[unsafe(no_mangle)]
    pub extern "C" fn buffer() -> *mut u8 {
        SESSION.with_borrow_mut(|s| s.2.as_mut_ptr())
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn size() -> usize {
        SESSION.with_borrow(|s| s.1.len())
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn update(len: usize, reset: bool) -> *const u8 {
        SESSION.with_borrow_mut(|s| {
            let data = &s.2[..len];
            if reset {
                let (bots, seed, chosen): (usize, u32, u8) = serde_json::from_slice(data).unwrap();
                s.0 = Game::solo(bots, seed, chosen)
            } else {
                s.0.tick(&[serde_json::from_slice(data).unwrap()])
            }
            s.1 = serde_json::to_vec(&s.0.snapshot()).unwrap();
            s.1.as_ptr()
        })
    }
    // A hosted room. The host keeps time and sockets, everything else is here.
    thread_local! {static KEYS:RefCell<Vec<Input>>=const{RefCell::new(vec![])};}
    #[unsafe(no_mangle)]
    pub extern "C" fn room_start(len: usize) {
        SESSION.with_borrow_mut(|s| {
            let (cast, seed): (Vec<u8>, u32) = serde_json::from_slice(&s.2[..len]).unwrap();
            KEYS.set(vec![Input::default(); cast.len()]);
            s.0 = Game::room(&cast, seed)
        })
    }
    // Text from a player's browser. Anything malformed is ignored.
    #[unsafe(no_mangle)]
    pub extern "C" fn room_input(player: usize, len: usize) {
        let input = SESSION.with_borrow(|s| serde_json::from_slice(s.2.get(..len)?).ok());
        if let Some(input) = input {
            KEYS.with_borrow_mut(|keys| {
                if let Some(key) = keys.get_mut(player) {
                    key.merge(input)
                }
            })
        }
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn room_idle(player: usize) {
        KEYS.with_borrow_mut(|keys| {
            if let Some(key) = keys.get_mut(player) {
                *key = Input::default()
            }
        })
    }
    // Returns the snapshot that shows the change, for a match that has ended.
    #[unsafe(no_mangle)]
    pub extern "C" fn room_gone(player: usize, gone: bool) -> *const u8 {
        SESSION.with_borrow_mut(|s| {
            s.0.hand_over(player, gone);
            s.1 = serde_json::to_vec(&s.0.snapshot()).unwrap();
            s.1.as_ptr()
        })
    }
    // Returns a snapshot every other tick and null in between.
    #[unsafe(no_mangle)]
    pub extern "C" fn room_tick() -> *const u8 {
        let keys: Vec<_> =
            KEYS.with_borrow_mut(|keys| keys.iter_mut().map(Input::consume).collect());
        SESSION.with_borrow_mut(|s| {
            s.0.tick(&keys);
            if s.0.time % 2 == 1 {
                return std::ptr::null();
            }
            s.1 = serde_json::to_vec(&s.0.snapshot()).unwrap();
            s.1.as_ptr()
        })
    }
    #[unsafe(no_mangle)]
    pub extern "C" fn room_over() -> bool {
        SESSION.with_borrow(|s| s.0.over())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn punch_warns_hits_and_can_be_dodged() {
        for jump in [false, true] {
            let mut g = Game::room(&[0, 1], 0);
            g.b[0] = Body::at(g.map.button);
            g.b[1] = Body::at(vec2(-2.7, -0.45));
            for _ in 0..45 {
                g.tick(&[])
            }
            assert_eq!(g.b[1].stun, 0);
            for i in 0..15 {
                g.tick(&[
                    Input::default(),
                    Input {
                        jump: jump && i == 0,
                        ..Default::default()
                    },
                ])
            }
            assert_eq!(g.b[0].hits, if jump { 0 } else { 1 });
        }
    }
    #[test]
    fn lid_cracks_before_it_drops_and_closes_again() {
        let mut g = Game::room(&[0, 1], 0);
        let lid = g.map.lids[0];
        g.b[0] = Body::at(lid);
        g.b[1] = Body::at(vec2(-5., 0.));
        for _ in 0..45 {
            g.tick(&[]);
            assert_eq!(g.b[0].y, 0.);
        }
        let escape = Input {
            x: 100,
            jump: true,
            ..Default::default()
        };
        for _ in 0..50 {
            g.tick(&[escape]);
            assert!(g.b[0].out > 0 || (g.b[0].pos - lid).abs().max_element() < 1.1);
        }
        assert!(g.b[0].out > 0);
        assert_eq!((g.event.1, g.event.2), ("fall", 0));
        for _ in 0..260 {
            g.tick(&[])
        }
        assert_eq!(g.lids[0], 0);
        assert!(!traps::over_hole(&g.map, g.lids, lid));
    }
    #[test]
    fn hard_landing_stays_on_the_deck() {
        let mut g = Game::room(&[0, 1], 0);
        for height in 1..40 {
            g.b[0] = Body::at(vec2(0., 3.));
            g.b[0].y = height as f32 * 0.17;
            for _ in 0..70 {
                g.tick(&[]);
                assert!(g.b[0].y >= 0. && g.b[0].out == 0);
            }
        }
    }
    #[test]
    fn crown_pays_double_in_the_finale() {
        let mut g = Game::room(&[0, 1], 0);
        for (left, gain) in [(FINALE + 5, 1), (FINALE, 2), (1, 2)] {
            g.time = g.end - left;
            g.b[0] = Body::at(vec2(0., -1.));
            g.b[1] = Body::at(vec2(-5., -5.));
            g.b[3] = Body::at(vec2(0., -1.));
            g.b[3].owner = Some(0);
            g.tick(&[]);
            assert_eq!(g.b[0].score, gain, "{left} ticks left");
        }
    }
    #[test]
    fn nobody_starts_on_a_lid() {
        for n in 2..=CAST.len() {
            let mut g = Game::room(&[0, 1, 2, 3][..n], 0);
            g.tick(&[]);
            assert_eq!(g.lids, traps::Lids::default());
        }
    }
    #[test]
    fn runner_clears_a_lid_and_the_crown_never_falls() {
        let mut g = Game::room(&[0, 1], 0);
        let lid = g.map.lids[0];
        g.b[0] = Body::at(lid - vec2(1.8, 0.));
        g.b[1] = Body::at(vec2(-5., 0.));
        for _ in 0..90 {
            g.tick(&[Input {
                x: 100,
                run: true,
                ..Default::default()
            }])
        }
        assert!(traps::over_hole(&g.map, g.lids, lid));
        assert!(g.b[0].out == 0 && g.b[0].y == 0.);
        g.b[3] = Body::at(lid);
        g.b[0].pos = vec2(5., 0.);
        for _ in 0..30 {
            g.tick(&[])
        }
        assert_eq!(g.b[3].y, 0.);
    }
    #[test]
    fn roller_warns_then_hits_only_its_lane() {
        let mut g = Game::room(&[0, 1], 0);
        while traps::roller(g.time, g.seed).is_none() {
            g.tick(&[])
        }
        let r = traps::roller(g.time, g.seed).unwrap();
        assert!(r.warning);
        g.b[0] = Body::at(vec2(0., r.pos.y));
        g.b[1] = Body::at(vec2(0., r.pos.y - 2. * r.pos.y.signum()));
        let start = g.time;
        while g.b[0].stun == 0 && g.time < start + 300 {
            g.tick(&[])
        }
        assert!(g.time > start + 75 && g.b[0].v.x * r.dir > 0.);
        for _ in 0..60 {
            g.tick(&[]);
            assert_eq!(g.b[1].stun, 0)
        }
    }
    fn duel() -> Game {
        let mut g = Game::room(&[0, 1], 0);
        for (i, body) in g.b.iter_mut().take(2).enumerate() {
            *body = Body::at(vec2(i as f32, -2.))
        }
        g
    }
    #[test]
    fn impact_and_recovery() {
        let mut g = duel();
        g.tick(&[Input {
            slap: true,
            ..Default::default()
        }]);
        for _ in 0..4 {
            g.tick(&[])
        }
        assert_eq!(g.b[1].stun, 0);
        g.tick(&[]);
        assert_eq!(g.b[1].stun, 26);
        assert_eq!(g.dolls[1].as_ref().unwrap().points.len(), 11);
        for _ in 0..26 {
            g.tick(&[])
        }
        assert!(g.dolls[1].is_none())
    }
    #[test]
    fn kicking_breaks_free_and_buys_time() {
        let kick = Input {
            jump: true,
            ..Default::default()
        };
        let grab = Input {
            grab: true,
            ..Default::default()
        };
        let mut g = duel();
        g.tick(&[grab]);
        for n in 1..=KICKS {
            assert_eq!(g.b[1].owner, Some(0));
            g.tick(&[Input::default(), kick]);
            assert_eq!(g.b[1].struggle, n);
        }
        assert!(g.b[1].owner.is_none() && g.b[0].held.is_none());
        assert!(g.b[0].stun > 0 && g.b[0].throws == 0);
        assert_eq!(g.event.1, "escape");
        // Both a throw and an escape leave a window without another lift.
        while g.b[0].stun + g.b[0].cd > 0 {
            g.tick(&[])
        }
        g.b[1].pos = g.b[0].pos + Vec2::X;
        g.tick(&[grab]);
        assert!(g.b[0].held.is_none());
        while g.b[1].grace > 0 {
            g.tick(&[])
        }
        g.b[1].pos = g.b[0].pos + Vec2::X;
        g.tick(&[grab]);
        assert_eq!(g.b[0].held, Some(1));
        assert_eq!(g.b[1].struggle, 0);
    }
    #[test]
    fn lift_throw_and_floor() {
        let mut g = duel();
        g.tick(&[Input {
            grab: true,
            x: 1,
            ..Default::default()
        }]);
        for _ in 0..12 {
            g.tick(&[])
        }
        assert_eq!(g.b[1].owner, Some(0));
        assert!(g.b[1].y > 1.4);
        g.tick(&[Input {
            release: true,
            ..Default::default()
        }]);
        assert_eq!(g.b[1].owner, Some(0), "the swing takes a moment");
        while g.b[0].hold < SWING {
            g.tick(&[])
        }
        assert!(g.b[1].owner.is_none() && g.b[1].flight > 0);
        assert_eq!(g.b[0].action, "throw");
        for _ in 0..55 {
            g.tick(&[]);
            if let Some(d) = &g.dolls[1] {
                for p in d.points {
                    assert!(p.is_finite() && p.y * 0.48 + g.b[1].y >= 0.)
                }
            }
        }
    }
    #[test]
    fn prop_respawns_and_input_bounded() {
        let mut g = duel();
        g.b[2].pos.x = 9.;
        for _ in 0..121 {
            g.tick(&[])
        }
        g.b[0].pos = g.b[2].pos;
        g.tick(&[Input {
            grab: true,
            ..Default::default()
        }]);
        assert_eq!(g.b[0].held, Some(2));
        g.tick(&[Input {
            x: 127,
            z: -128,
            release: true,
            ..Default::default()
        }]);
        assert!(g.b[2].owner.is_none());
        assert!(g.b[0].v.length() <= 5.5)
    }
    #[test]
    fn two_players_can_score() {
        let mut g = Game::room(&[0, 1], 0);
        for _ in 0..50 {
            g.tick(&[Input {
                z: -1,
                ..Default::default()
            }])
        }
        assert!(g.b[0].score > 0);
        for _ in 0..165 {
            g.tick(&[Input {
                x: 1,
                run: true,
                ..Default::default()
            }])
        }
        for _ in 0..50 {
            g.tick(&[
                Input::default(),
                Input {
                    z: 1,
                    ..Default::default()
                },
            ])
        }
        assert!(g.b[1].score > 0)
    }
    #[test]
    fn aim_overrides_strafe_and_closer_enemy_behind() {
        let mut g = Game::room(&[0, 1, 2], 0);
        for (i, z) in [0., 0.98, -1.32].into_iter().enumerate() {
            g.b[i] = Body::at(vec2(3., z));
        }
        g.tick(&[Input {
            x: 1,
            aim: [0, -100],
            slap: true,
            ..Default::default()
        }]);
        for _ in 0..5 {
            g.tick(&[Input {
                aim: [100, 0],
                ..Default::default()
            }]);
        }
        assert_eq!(g.b[1].stun, 0);
        assert!(g.b[2].v.y < -5.);
        g.b[0].held = Some(3);
        g.b[0].lifting_prop = true;
        g.b[3].owner = Some(0);
        g.act(
            0,
            Input {
                aim: [-100, 0],
                z: 1,
                release: true,
                ..Default::default()
            },
            None,
        );
        assert!(g.b[3].v.x < -10.);
    }
    #[test]
    fn route_reacts_to_pursuit() {
        let mut g = Game::solo(1, 1, 0);
        g.b[1].pos = Vec2::ZERO;
        g.b[0].pos = vec2(2., 0.);
        assert!(g.escape(1, 2).x < 0.);
        g.b[0].pos = vec2(-2., 0.);
        assert!(g.escape(1, 2).x > 0.);
    }
    #[test]
    fn hills_follow_feet_and_allow_jump() {
        let mut g = Game::room(&[0, 1], 0);
        g.b[0].pos = vec2(5., 3.7);
        g.tick(&[]);
        assert_eq!(g.b[0].y, g.map.hills()[3]);
        g.tick(&[Input {
            jump: true,
            ..Default::default()
        }]);
        assert!(g.b[0].y > g.map.hills()[3]);
    }
    #[test]
    fn a_bot_plays_for_someone_who_left() {
        let mut g = Game::room(&[0, 1], 0);
        let start = g.b[1].pos;
        g.tick(&[]);
        assert_eq!(g.b[1].pos, start);
        g.hand_over(1, true);
        assert_eq!((g.event.1, g.event.2), ("leave", 1));
        for _ in 0..60 {
            g.tick(&[])
        }
        assert!(g.b[1].pos.distance(start) > 1.);
        g.hand_over(1, false);
        assert!(g.b[1].bot.is_none() && g.event.1 == "back");
        // Someone who is already here, or nobody at all, changes nothing.
        g.event.1 = "";
        g.hand_over(1, false);
        g.hand_over(9, true);
        assert_eq!(g.event.1, "");
    }
    #[test]
    fn distinct_bots_and_payback() {
        let mut g = Game::solo(9, 1, 3);
        let names: Vec<_> = (0..g.n).map(|i| g.name(i)).collect();
        assert_eq!(names, ["Piko", "Bumpo", "Mimi", "Boba"]);
        for (i, body) in g.b.iter().enumerate().take(g.n).skip(1) {
            let bot = body.bot.unwrap();
            assert_eq!(bot.kind, (i + 1) % 5);
            assert!(bot.weights[bot.kind] > 0.9);
        }
        let mut payback = false;
        for _ in 0..g.end {
            g.tick(&[]);
            payback |= g.event.1 == "payback" && g.event.2 > 0 && g.event.3 > 0
        }
        assert!(payback)
    }
}
