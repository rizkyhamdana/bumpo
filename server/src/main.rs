use axum::{
    Router,
    extract::{
        State,
        ws::{Message, WebSocket, WebSocketUpgrade},
    },
    response::{Html, IntoResponse},
    routing::get,
};
use bumpo::{CAST, Game, Input};
use serde_json::json;
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tokio::{
    sync::watch,
    time::{MissedTickBehavior, interval, timeout},
};
type Lobby = Arc<Mutex<HashMap<String, Room>>>;
struct Player {
    skin: u8,
    tx: watch::Sender<String>,
    key: Input,
    last: Instant,
    // Proves that someone coming back owns this seat.
    secret: String,
    gone: bool,
}
#[derive(Default)]
struct Room {
    players: Vec<Player>,
    game: Option<Game>,
    countdown: u32,
}
impl Room {
    fn broadcast(&self, msg: String) {
        for p in &self.players {
            p.tx.send_replace(msg.clone());
        }
    }
    fn status(&self, code: &str) {
        let skins: Vec<_> = self.players.iter().map(|p| p.skin).collect();
        for (i, p) in self.players.iter().enumerate() {
            p.tx.send_replace(
                json!({"code":code,"id":i,"count":self.players.len(),"skins":skins,"key":p.secret})
                    .to_string(),
            );
        }
    }
    fn host(&self) -> Option<usize> {
        self.players.iter().position(|p| !p.gone)
    }
    // A bot plays for whoever leaves, so the match goes on for the others.
    fn hand_over(&mut self, seat: usize, gone: bool) {
        self.players[seat].gone = gone;
        let Some(g) = self.game.as_mut() else { return };
        g.hand_over(seat, gone);
        if g.over() {
            let snapshot = g.snapshot().to_string();
            self.broadcast(snapshot)
        }
    }
    fn start(&mut self, code: &str) {
        if self.players.iter().any(|p| p.gone) {
            self.players.retain(|p| !p.gone);
            self.game = None;
            self.status(code);
        }
        if self.players.len() >= 2 {
            let cast: Vec<_> = self.players.iter().map(|p| p.skin).collect();
            self.game = Some(Game::room(&cast, arena_seed()));
            // The next tick announces three, after everyone read their seat.
            self.countdown = 181;
        }
    }
    fn advance(&mut self) {
        let Some(g) = self.game.as_mut() else { return };
        if self.countdown > 0 {
            self.countdown -= 1;
            if self.countdown % 60 == 0 {
                self.broadcast(json!({"countdown":self.countdown/60}).to_string())
            }
            return;
        }
        if g.time == g.end {
            return;
        }
        let keys: Vec<_> = self
            .players
            .iter_mut()
            .map(|p| {
                if p.last.elapsed() > Duration::from_millis(350) {
                    p.key = Input::default();
                    p.key
                } else {
                    p.key.consume()
                }
            })
            .collect();
        g.tick(&keys);
        if g.time % 2 == 0 {
            let snapshot = g.snapshot().to_string();
            self.broadcast(snapshot)
        }
    }
}
fn letters<const N: usize>() -> Result<String, &'static str> {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).map_err(|_| "code")?;
    Ok(bytes
        .iter()
        .map(|v| b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[(v % 32) as usize] as char)
        .collect())
}
// Requests read code:character, plus the key of someone coming back.
fn register(
    map: &mut HashMap<String, Room>,
    request: &str,
    tx: watch::Sender<String>,
) -> Result<String, &'static str> {
    let (request, secret) = match request.rmatch_indices(':').next() {
        Some((at, _)) if request[..at].contains(':') => (&request[..at], &request[at + 1..]),
        _ => (request, ""),
    };
    let (request, skin) = match request.split_once(':') {
        Some((code, value)) => (
            code,
            value
                .parse::<u8>()
                .ok()
                .filter(|&n| usize::from(n) < CAST.len())
                .ok_or("character")?,
        ),
        None => (request, 0),
    };
    let code = if request == "create" {
        if map.len() >= 64 {
            return Err("busy");
        }
        loop {
            let s = letters::<7>()?;
            if !map.contains_key(&s) {
                map.insert(s.clone(), Room::default());
                break s;
            }
        }
    } else {
        request.to_owned()
    };
    let room = map.get_mut(&code).ok_or("missing")?;
    if room.game.is_some() {
        if let Some(seat) = room.players.iter().position(|p| p.secret == secret) {
            // An empty message tells the old connection to close.
            let old = std::mem::replace(&mut room.players[seat].tx, tx);
            old.send_replace(String::new());
            room.players[seat].last = Instant::now();
            room.hand_over(seat, false);
            return Ok(code);
        }
        return Err("running");
    }
    if room.players.len() >= CAST.len() {
        return Err("full");
    }
    // Every character plays once, so a taken one gives way to the next that is free.
    let skin = (0..CAST.len() as u8)
        .map(|step| (skin + step) % CAST.len() as u8)
        .find(|n| room.players.iter().all(|p| p.skin != *n))
        .ok_or("full")?;
    let secret = letters::<16>()?;
    room.players.push(Player {
        skin,
        tx,
        key: Input::default(),
        last: Instant::now(),
        secret,
        gone: false,
    });
    room.status(&code);
    Ok(code)
}
// A fresh arena for every match. BUMPO_SEED pins it for repeatable tests.
fn arena_seed() -> u32 {
    if let Some(seed) = std::env::var("BUMPO_SEED")
        .ok()
        .and_then(|s| s.parse().ok())
    {
        return seed;
    }
    let mut bytes = [0; 4];
    // Without randomness the match still starts, only with a familiar arena.
    let _ = getrandom::fill(&mut bytes);
    u32::from_le_bytes(bytes) % 9999 + 1
}
async fn connection(mut socket: WebSocket, lobby: Lobby) {
    let Ok(Some(Ok(Message::Text(request)))) =
        timeout(Duration::from_secs(10), socket.recv()).await
    else {
        return;
    };
    let (tx, mut rx) = watch::channel(String::new());
    let result = register(&mut lobby.lock().unwrap(), &request, tx.clone());
    let code = match result {
        Ok(s) => s,
        Err(e) => {
            let _ = socket
                .send(Message::Text(json!({"error":e}).to_string().into()))
                .await;
            return;
        }
    };
    let mut window = Instant::now();
    let mut rate = 0;
    loop {
        tokio::select! {
        _=rx.changed()=>{
        let s=rx.borrow_and_update().clone();if s.is_empty(){break}
        if !matches!(timeout(Duration::from_secs(4),socket.send(Message::Text(s.into()))).await,Ok(Ok(()))){break}
        }
        msg=timeout(Duration::from_secs(35),socket.recv())=>{
        let Ok(Some(Ok(msg)))=msg else{break};
        if matches!(msg,Message::Close(_)){break}
        if window.elapsed().as_secs()>=1{window=Instant::now();rate=0}rate+=1;if rate>150{break}
        let Message::Text(s)=msg else{continue};
        let mut map=lobby.lock().unwrap();let Some(room)=map.get_mut(&code)else{break};
        let Some(i)=room.players.iter().position(|p|p.tx.same_channel(&tx))else{break};
        if s=="start"&&room.host()==Some(i)&&room.game.as_ref().is_none_or(Game::over){
        room.start(&code);
        }else if room.game.is_some()&&let Ok(k)=serde_json::from_str::<Input>(&s){
        let p=&mut room.players[i];p.key.merge(k);p.last=Instant::now();
        }
        }
        }
    }
    let mut map = lobby.lock().unwrap();
    if let Some(room) = map.get_mut(&code) {
        // Someone who came back already holds this seat through another socket.
        let Some(seat) = room.players.iter().position(|p| p.tx.same_channel(&tx)) else {
            return;
        };
        if room.game.is_some() {
            room.hand_over(seat, true)
        } else {
            room.players.remove(seat);
            room.status(&code)
        }
        if room.host().is_none() {
            map.remove(&code);
        }
    }
}
#[tokio::main]
async fn main() {
    let lobby = Lobby::default();
    let clock = lobby.clone();
    tokio::spawn(async move {
        let mut ticks = interval(Duration::from_nanos(1_000_000_000 / 60));
        ticks.set_missed_tick_behavior(MissedTickBehavior::Skip);
        loop {
            ticks.tick().await;
            for room in clock.lock().unwrap().values_mut() {
                room.advance()
            }
        }
    });
    let app = Router::new()
        .route(
            "/",
            get(|| async { Html(include_str!("../../Bumpo.html")) }),
        )
        .route(
            "/ws",
            get(
                |ws: WebSocketUpgrade, State(state): State<Lobby>| async move {
                    ws.max_message_size(512)
                        .max_frame_size(512)
                        .on_upgrade(move |socket| connection(socket, state))
                        .into_response()
                },
            ),
        )
        .with_state(lobby);
    let addr = std::env::var("BUMPO_ADDR").unwrap_or_else(|_| "127.0.0.1:8136".into());
    let listener = tokio::net::TcpListener::bind(&addr).await.unwrap();
    println!("Bumpo http://{addr}/");
    axum::serve(listener, app).await.unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn room_capacity_and_isolation() {
        let mut rooms = HashMap::new();
        let join = |rooms: &mut HashMap<String, Room>, request: &str| {
            register(rooms, request, watch::channel(String::new()).0)
        };
        let a = join(&mut rooms, "create").unwrap();
        let b = join(&mut rooms, "create").unwrap();
        assert_ne!(a, b);
        assert_eq!(a.len(), 7);
        let taken = format!("{a}:2");
        for _ in 1..4 {
            join(&mut rooms, &taken).unwrap();
        }
        let skins: Vec<_> = rooms[&a].players.iter().map(|p| p.skin).collect();
        assert_eq!(skins, [0, 2, 3, 1]);
        assert_eq!(join(&mut rooms, &a), Err("full"));
        assert_eq!(rooms[&b].players.len(), 1);
        // Only the key of a seat opens a running match again.
        let room = rooms.get_mut(&a).unwrap();
        room.start(&a);
        room.hand_over(0, true);
        assert_eq!(room.host(), Some(1));
        let secret = room.players[0].secret.clone();
        for wrong in [a.clone(), format!("{a}:0:"), format!("{a}:0:WRONG")] {
            assert_eq!(join(&mut rooms, &wrong), Err("running"));
        }
        join(&mut rooms, &format!("{a}:0:{secret}")).unwrap();
        assert_eq!(rooms[&a].host(), Some(0));
        // A rematch leaves out whoever is still away.
        let room = rooms.get_mut(&a).unwrap();
        room.hand_over(2, true);
        room.start(&a);
        assert_eq!(room.players.len(), 3);
        assert!(join(&mut rooms, "invalid").is_err());
    }
}
