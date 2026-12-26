// Keep the original minutes for filtering and sorting. Format both ends of a range.
export function formatDuration(text, compact = false) {
  function duration(value) {
    const hours = Math.floor(value / 60);
    const minutes = value % 60;
    if (!hours) return value + (compact ? "m" : " min");
    const whole = hours + (compact ? "h" : " hr");
    return minutes ? whole + " " + minutes + (compact ? "m" : " min") : whole;
  }

  return text.replace(
    /\b(\d+)(?:[–-](\d+))? minutes?\b/g,
    (original, start, end) => {
      if (Number(end || start) < 60)
        return compact ? original.replace(/minutes?$/, "min") : original;
      return end
        ? duration(start) + (compact ? "–" : " – ") + duration(end)
        : duration(start);
    },
  );
}
