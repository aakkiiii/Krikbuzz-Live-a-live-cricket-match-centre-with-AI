import { GoogleGenAI } from '@google/genai';

function deliveryFacts(ball) {
  return {
    batter: ball.batter,
    bowler: ball.bowler,
    innings: ball.innings,
    over: ball.over,
    delivery: ball.delivery,
    batterRuns: ball.runs,
    extraRuns: ball.extraRuns ?? 0,
    extraType: ball.extraType ?? 'none',
    wicket: Boolean(ball.wicket),
  };
}

export function fallbackCommentary(ball) {
  const batter = ball.batter || 'The batter';
  const bowler = ball.bowler || 'The bowler';
  if (ball.wicket) return `Wicket! ${bowler} removes ${batter}.`;
  if (ball.extraType === 'wide') return `Wide from ${bowler}; ${ball.extraRuns ?? 1} extra run added.`;
  if (ball.extraType === 'no-ball') return `No-ball from ${bowler}; ${ball.runs ?? 0} off the bat and an extra run.`;
  if (ball.runs === 6) return `Six! ${batter} clears the rope.`;
  if (ball.runs === 4) return `Four! ${batter} finds the boundary.`;
  return `${batter} gets ${ball.runs ?? 0} from ${bowler}.`;
}

function parseJsonResponse(response) {
  try {
    const payload = JSON.parse(response.text ?? '');
    return typeof payload === 'object' && payload !== null ? payload : null;
  } catch {
    return null;
  }
}

function commentaryUsesOnlyDeliveryFacts(text, facts) {
  const allowedNumbers = new Set(Object.values(facts).filter((value) => typeof value === 'number').map(String));
  const responseNumbers = text.match(/\d+(?:\.\d+)?/g) ?? [];
  return responseNumbers.every((number) => allowedNumbers.has(number));
}

export function createAiService({
  apiKey = process.env.GEMINI_API_KEY,
  apiUri = process.env.GEMINI_API_URI,
  model = process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite',
  client,
} = {}) {
  let genai = client;
  function getClient() {
    if (!genai && apiKey) {
      genai = new GoogleGenAI({
        apiKey,
        ...(apiUri ? { httpOptions: { baseUrl: apiUri } } : {}),
      });
    }
    return genai;
  }

  async function generateCommentary(ball) {
    const facts = deliveryFacts(ball);
    try {
      const activeClient = getClient();
      if (!activeClient) return { text: fallbackCommentary(ball), source: 'fallback' };
      const response = await activeClient.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ text: [
          'Write one concise, energetic cricket commentary line for this delivery.',
          'Use only the provided delivery facts. Do not invent a batter, bowler, score, match situation, or outcome.',
          'Return JSON only with one string field named "commentary".',
          JSON.stringify(facts),
        ].join('\n') }] }],
        config: { responseMimeType: 'application/json' },
      });
      const parsed = parseJsonResponse(response);
      if (typeof parsed?.commentary !== 'string' || !parsed.commentary.trim()) throw new Error('Invalid commentary response');
      const commentary = parsed.commentary.trim().slice(0, 300);
      if (!commentaryUsesOnlyDeliveryFacts(commentary, facts)) throw new Error('Commentary does not match delivery facts');
      return { text: commentary, source: 'gemini' };
    } catch {
      return { text: fallbackCommentary(ball), source: 'fallback' };
    }
  }

  async function formatMatchAnswer(question, facts) {
    const activeClient = getClient();
    if (!activeClient) {
      const error = new Error('Ask the Match is unavailable because GEMINI_API_KEY is not configured');
      error.status = 503;
      throw error;
    }
    const response = await activeClient.models.generateContent({
      model,
      contents: [{ role: 'user', parts: [{ text: [
        'Answer this match question using only the JSON facts supplied below.',
        'Do not calculate new statistics, add players, infer match events, or use outside cricket knowledge.',
        'If a requested fact is absent, say the available match data is insufficient.',
        'Return JSON only with one concise string field named "answer".',
        `Question: ${JSON.stringify(question)}`,
        `Facts: ${JSON.stringify(facts)}`,
      ].join('\n') }] }],
      config: { responseMimeType: 'application/json' },
    });
    const parsed = parseJsonResponse(response);
    if (typeof parsed?.answer !== 'string' || !parsed.answer.trim()) throw new Error('Invalid Ask the Match response');
    const answer = parsed.answer.trim().slice(0, 400);
    const allowedNumbers = new Set(JSON.stringify(facts).match(/\d+(?:\.\d+)?/g) ?? []);
    const answerNumbers = answer.match(/\d+(?:\.\d+)?/g) ?? [];
    if (answerNumbers.some((number) => !allowedNumbers.has(number))) return null;
    if (facts.name && !answer.toLowerCase().includes(facts.name.toLowerCase())) return null;
    return answer;
  }

  return { generateCommentary, formatMatchAnswer };
}

export const aiService = createAiService();
