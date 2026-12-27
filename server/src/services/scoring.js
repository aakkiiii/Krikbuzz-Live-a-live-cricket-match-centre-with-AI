export function calculateScoreboard(balls, innings = 1, cycle) {
  const inningsBalls = balls.filter((ball) => (
    ball.innings === innings && (cycle === undefined || (ball.cycle ?? 1) === cycle)
  ));
  const legalBalls = inningsBalls.reduce((count, ball) => count + (ball.legal ? 1 : 0), 0);
  const runs = inningsBalls.reduce((sum, ball) => sum + ball.runs + (ball.extraRuns ?? 0), 0);
  const wickets = inningsBalls.reduce((sum, ball) => sum + (ball.wicket ? 1 : 0), 0);
  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  const runRate = legalBalls === 0 ? 0 : Number(((runs * 6) / legalBalls).toFixed(2));

  return { innings, runs, wickets, legalBalls, overs, runRate };
}
