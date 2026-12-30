// The clip plays by itself only while it is on screen and motion is welcome.
const video = document.querySelector("video");
const toggle = document.querySelector(".toggle");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let stopped = calm.matches;
const label = () =>
  (toggle.textContent = video.paused ? "Putar rekaman" : "Jeda rekaman");
video.onplay = video.onpause = label;
toggle.onclick = () => {
  stopped = !video.paused;
  if (stopped) video.pause();
  else video.play();
};
new IntersectionObserver(
  ([entry]) => {
    if (!entry.isIntersecting) video.pause();
    else if (!stopped) video.play().catch(label);
  },
  { threshold: 0.35 },
).observe(video);

// Real layouts from the game, one after another in a random order.
const maps = [...document.querySelectorAll(".map img")];
let shown = 0;
document.querySelector(".shuffle button").onclick = () => {
  const step = 1 + Math.floor(Math.random() * (maps.length - 1));
  shown = (shown + step) % maps.length;
  maps.forEach((map, i) => map.classList.toggle("on", i === shown));
};

// On a phone the button hands the address over to a computer.
const address = new URL("./", location.href).href;
for (const button of document.querySelectorAll(".send"))
  button.onclick = async () => {
    try {
      if (navigator.share)
        await navigator.share({ title: "Bumpo", url: address });
      else {
        await navigator.clipboard.writeText(address);
        button.textContent = "Link tersalin";
      }
    } catch (error) {
      // Closing the share sheet is a choice, not a failure.
      if (error.name !== "AbortError") button.textContent = address;
    }
  };
