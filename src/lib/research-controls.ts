// Match the painted range track to its native input value, including keyboard and scripted updates.
export function updateRangeTrack(input: HTMLInputElement) {
  const min = Number(input.min);
  const max = Number(input.max);
  const progress = ((Number(input.value) - min) / (max - min)) * 100;
  input.style.setProperty("--range-progress", `${progress}%`);
}
