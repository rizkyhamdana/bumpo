export function cameraAim(view, yaw) {
  return view === 2
    ? [0, 0]
    : [Math.round(-100 * Math.sin(yaw)), Math.round(-100 * Math.cos(yaw))];
}
export function positionCamera(
  follow,
  mode,
  yaw,
  pitch,
  distance,
  { x, y, z },
  lift = 0,
) {
  const sx = Math.sin(yaw),
    sz = Math.cos(yaw);
  if (mode === 1) {
    // Step back and look up so a carried opponent stays in view.
    const back = 0.9 * lift;
    const drop = Math.tan(0.226 - 0.37 * lift + pitch);
    follow.position.set(x + sx * back, y + 1.28, z + sz * back);
    follow.lookAt(
      x + sx * (back - 2),
      y + 1.28 - 2 * drop,
      z + sz * (back - 2),
    );
    return;
  }
  follow.position.set(
    x + sx * distance,
    y + 1.2 + distance * (0.62 + pitch),
    z + sz * distance,
  );
  follow.lookAt(x - sx * 2, y + 0.64, z - sz * 2);
}
