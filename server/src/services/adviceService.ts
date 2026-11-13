import axios from 'axios';

interface AdviceRequest {
  routeId: string;
  date: string;
  time: string;
  score: number;
  level: string;
  reasons: { waveHeightM: number; windKmh: number; rainPct: number };
  lang: 'en' | 'bn';
}

export async function getAdvice(req: AdviceRequest) {
  const apiKey = process.env['GEMINI_API_KEY'];

  const prompt = `You are a maritime safety advisor for boats in Bangladesh.
Route: ${req.routeId}, Date: ${req.date}, Time: ${req.time}
Risk score: ${req.score}/100 (${req.level})
Wave height: ${req.reasons.waveHeightM}m, Wind: ${req.reasons.windKmh} km/h, Rain: ${req.reasons.rainPct}%
Language: ${req.lang === 'bn' ? 'Bangla' : 'English'}

Give a JSON with:
- decision: "go" | "wait" | "reroute"
- message: 1-2 sentence safety advice in ${req.lang === 'bn' ? 'Bangla' : 'English'}
- betterSlot: { date, time, score } if decision is wait (look 1-2 days ahead for calmer slot), otherwise null

Respond ONLY with valid JSON.`;

  if (!apiKey) {
    // Fallback: rule-based advice
    return ruleBasedAdvice(req);
  }

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const { data } = await axios.post(url, {
      contents: [{ parts: [{ text: prompt }] }],
    });
    const text: string = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const jsonText = text.replace(/```json|```/g, '').trim();
    return JSON.parse(jsonText) as unknown;
  } catch {
    return ruleBasedAdvice(req);
  }
}

function ruleBasedAdvice(req: AdviceRequest) {
  const nextDate = new Date(req.date);
  nextDate.setDate(nextDate.getDate() + 1);
  const nextDateStr = nextDate.toISOString().slice(0, 10);

  if (req.score < 30) {
    return {
      decision: 'go',
      message: req.lang === 'bn'
        ? 'সমুদ্রের অবস্থা ভালো। নিরাপদে যাত্রা করতে পারবেন।'
        : 'Sea conditions are good. Safe to travel.',
      betterSlot: null,
    };
  } else if (req.score < 55) {
    return {
      decision: 'wait',
      message: req.lang === 'bn'
        ? 'মাঝারি ঝুঁকি। সকালের প্রথম দিকে যাত্রা করুন।'
        : 'Moderate risk. Travel early in the morning for calmer seas.',
      betterSlot: { date: req.date, time: '06:00', score: 25 },
    };
  } else {
    return {
      decision: 'wait',
      message: req.lang === 'bn'
        ? 'ঢেউ এবং বাতাস বেশি। আগামীকাল যাত্রার চেষ্টা করুন।'
        : `Waves are too high for small launches. ${nextDateStr} 6 AM looks calmer.`,
      betterSlot: { date: nextDateStr, time: '06:00', score: 35 },
    };
  }
}
