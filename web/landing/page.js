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
