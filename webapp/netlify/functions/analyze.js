// netlify/functions/analyze.js
// ─────────────────────────────────────────────────────────────────
// Backend-Proxy für Claude API.
// Schützt: Prompt-Logik, Cleaning-Algorithmus, API-Key-Handling.
// Der Browser sendet nur Rohtext + optionale Frage.
// ─────────────────────────────────────────────────────────────────

exports.handler = async function (event) {

  // Nur POST erlauben
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Method Not Allowed' }) };
  }

  // CORS – nur von eigener Domain
  const headers = {
    'Access-Control-Allow-Origin': 'https://pasteinsights.netlify.app',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json'
  };

  // Preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers };
  }

  // Request parsen
  let body;
  try {
    body = JSON.parse(event.body);
  } catch (_) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Ungültiger Request.' }) };
  }

  const { comments, question, apiKey } = body;

  // Validierung
  if (!apiKey || !apiKey.startsWith('sk-ant')) {
    return { statusCode: 401, headers, body: JSON.stringify({ error: 'Kein gültiger API-Key.' }) };
  }

  if (!comments || !Array.isArray(comments) || comments.length === 0) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Keine Kommentare übergeben.' }) };
  }

  if (comments.length > 800) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Zu viele Kommentare (max. 800).' }) };
  }

  // ─── Prompt-Logik (serverseitig, nicht im Browser sichtbar) ───
  const commentsText = comments.map((c, i) => `[${i + 1}] ${c}`).join('\n\n');

  let prompt = `Du bist ein strategischer Diskurs-Analyst. Du hilfst professionellen Nutzern dabei, öffentliche Fachdiskussionen auf LinkedIn schnell und präzise zu verstehen und sich optimal zu positionieren. Antworte auf Deutsch.

KOMMENTARE (${comments.length} Stück):
${commentsText}

Erstelle eine strukturierte Analyse im folgenden JSON-Format:

{
  "stimmung": {
    "positiv": <Zahl 0-100>,
    "neutral": <Zahl 0-100>,
    "kritisch": <Zahl 0-100>,
    "zusammenfassung": "<1-2 präzise Sätze über die dominante Stimmung und Tonalität>"
  },
  "hauptthemen": ["<Thema 1>", "<Thema 2>", "<Thema 3>", "<Thema 4 optional>"],
  "kernaussagen": "<3-4 Sätze: Welche Argumente dominieren? Wo gibt es Konsens, wo Polarisierung?>",
  "diskurs_dynamik": {
    "konsens_niveau": <Zahl 0-100, 100 = vollständiger Konsens>,
    "polarisierung": "<Kurze Beschreibung der Konfliktlinien falls vorhanden, sonst 'Kein signifikanter Konflikt'>",
    "emotionalitaet": "<niedrig|mittel|hoch>"
  },`;

  if (question) {
    prompt += `
  "frage_analyse": {
    "bereits_diskutiert": <true|false>,
    "relevante_kommentare": "<Welche Kommentare adressieren das Thema bereits? Kurze Zusammenfassung>",
    "empfehlung": "<Konkrete Empfehlung: Soll die Person kommentieren? Was kann sie Neues beitragen?>"
  },`;
  }

  prompt += `
  "luecken": "<Welche Perspektiven, Argumente oder Aspekte fehlen in der Diskussion? Was wäre ein wertvoller, noch nicht genannter Beitrag?>",
  "formulierungshilfe": "<Formuliere einen beispielhaften Kommentar der echten strategischen Mehrwert bringt, zur Diskussion passt und die Person als Thought Leader positioniert>"
}

${question ? `Die Person möchte folgendes kommentieren oder fragen: "${question}"` : ''}

Wichtig: Antworte NUR mit dem JSON-Objekt. Kein Text davor oder danach.`;

  // ─── Claude API Call ───────────────────────────────────────────
  let claudeRes;
  try {
    claudeRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 3000,
        messages: [{ role: 'user', content: prompt }]
      })
    });
  } catch (err) {
    return {
      statusCode: 502,
      headers,
      body: JSON.stringify({ error: 'Verbindung zur KI fehlgeschlagen. Bitte erneut versuchen.' })
    };
  }

  if (!claudeRes.ok) {
    let errMsg = `HTTP ${claudeRes.status}`;
    try {
      const errData = await claudeRes.json();
      errMsg = errData.error?.message || errMsg;
    } catch (_) {}
    return { statusCode: claudeRes.status, headers, body: JSON.stringify({ error: errMsg }) };
  }

  // ─── Antwort parsen ────────────────────────────────────────────
  const claudeData = await claudeRes.json();
  const rawText = claudeData.content?.[0]?.text || '';
  const cleanedText = rawText.replace(/```json|```/g, '').trim();

  let analysis;
  try {
    analysis = JSON.parse(cleanedText);
  } catch (_) {
    const match = cleanedText.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        analysis = JSON.parse(match[0]);
      } catch (_) {
        return {
          statusCode: 500,
          headers,
          body: JSON.stringify({ error: 'KI-Antwort konnte nicht verarbeitet werden. Bitte erneut versuchen.' })
        };
      }
    } else {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ error: 'KI-Antwort konnte nicht verarbeitet werden. Bitte erneut versuchen.' })
      };
    }
  }

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({ success: true, analysis })
  };
};
