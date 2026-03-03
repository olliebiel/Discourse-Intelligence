// popup.js

const apiKeyInput = document.getElementById('apiKeyInput');
const saveKeyBtn = document.getElementById('saveKeyBtn');
const keyStatus = document.getElementById('keyStatus');
const analyzeBtn = document.getElementById('analyzeBtn');
const resultsSection = document.getElementById('resultsSection');
const commentCount = document.getElementById('commentCount');
const pageStatus = document.getElementById('pageStatus');
const userQuestion = document.getElementById('userQuestion');
const settingsToggle = document.getElementById('settingsToggle');
const settingsContent = document.getElementById('settingsContent');
const settingsArrow = document.getElementById('settingsArrow');

// Settings toggle
settingsToggle.addEventListener('click', () => {
  const isOpen = settingsContent.classList.toggle('open');
  settingsArrow.textContent = isOpen ? '▲' : '▼';
});

// Load saved API key
chrome.storage.local.get(['claudeApiKey'], (result) => {
  if (result.claudeApiKey) {
    apiKeyInput.value = result.claudeApiKey;
    updateKeyStatus(true);
  } else {
    settingsContent.classList.add('open');
    settingsArrow.textContent = '▲';
  }
});

// Check if on LinkedIn
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const url = tabs[0]?.url || '';
  if (url.includes('linkedin.com')) {
    pageStatus.textContent = '✓ LinkedIn';
    pageStatus.style.color = '#6af';
  } else {
    pageStatus.textContent = '✗ Kein LinkedIn';
    pageStatus.style.color = '#f87';
    analyzeBtn.disabled = true;
    analyzeBtn.title = 'Bitte öffne einen LinkedIn-Post';
  }
});

// Save API key
saveKeyBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (!key || !key.startsWith('sk-ant')) {
    keyStatus.textContent = '✗ Ungültiger Key (muss mit sk-ant beginnen)';
    keyStatus.className = 'key-status missing';
    return;
  }
  chrome.storage.local.set({ claudeApiKey: key }, () => {
    updateKeyStatus(true);
    settingsContent.classList.remove('open');
    settingsArrow.textContent = '▼';
  });
});

function updateKeyStatus(saved) {
  if (saved) {
    keyStatus.textContent = '✓ API-Key gespeichert';
    keyStatus.className = 'key-status ok';
  } else {
    keyStatus.textContent = '⚠ Kein Key gespeichert';
    keyStatus.className = 'key-status missing';
  }
}

// Main analyze action
analyzeBtn.addEventListener('click', async () => {
  const { claudeApiKey } = await chrome.storage.local.get(['claudeApiKey']);

  if (!claudeApiKey) {
    showError('Bitte zuerst einen API-Key eingeben und speichern.');
    settingsContent.classList.add('open');
    return;
  }

  resultsSection.innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
      <span>Kommentare werden geladen...</span>
    </div>`;
  commentCount.textContent = '';
  analyzeBtn.disabled = true;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });
  } catch (e) {
    // Bereits injiziert – kein Problem
  }

  chrome.tabs.sendMessage(tab.id, { action: 'scrapeComments' }, async (response) => {
    if (chrome.runtime.lastError || !response) {
      showError('Konnte Seite nicht lesen. Bitte lade die LinkedIn-Seite neu und versuche es nochmal.');
      analyzeBtn.disabled = false;
      return;
    }

    const { postText, comments } = response;

    if (comments.length === 0) {
      showInfo('Keine Kommentare gefunden. Stelle sicher, dass du einen LinkedIn-Post geöffnet hast und die Kommentare sichtbar (ausgeklappt) sind.');
      analyzeBtn.disabled = false;
      return;
    }

    commentCount.textContent = `${comments.length} Kommentar(e) gefunden`;

    resultsSection.innerHTML = `
      <div class="loading">
        <div class="spinner"></div>
        <span>KI analysiert ${comments.length} Kommentare...</span>
      </div>`;

    const question = userQuestion.value.trim();
    const prompt = buildPrompt(postText, comments, question);

    try {
      const analysis = await callClaude(prompt);
      displayResults(analysis, comments.length);
    } catch (err) {
      showError(`Fehler bei der KI-Analyse: ${err.message}`);
    }

    analyzeBtn.disabled = false;
  });
});

function buildPrompt(postText, comments, userQuestion) {
  const commentsText = comments.map((c, i) => `[${i+1}] ${c}`).join('\n\n');

  let prompt = `Du bist ein hilfreicher Assistent, der LinkedIn-Kommentare analysiert. Antworte auf Deutsch.

POST-TEXT:
${postText || '(nicht verfügbar)'}

KOMMENTARE (${comments.length} Stück):
${commentsText}

Bitte analysiere die Kommentare und erstelle eine strukturierte Analyse im folgenden JSON-Format:

{
  "stimmung": {
    "positiv": <Prozent als Zahl z.B. 60>,
    "neutral": <Prozent>,
    "kritisch": <Prozent>,
    "zusammenfassung": "<1-2 Sätze über die allgemeine Stimmung>"
  },
  "diskurs_dynamik": {
    "konsens_niveau": <Zahl 0-100, wie einig sind sich die Kommentatoren>,
    "emotionalitaet": "<niedrig|mittel|hoch>",
    "polarisierung": "<1 Satz: Gibt es klare Lager oder breiten Konsens?>"
  },
  "hauptthemen": ["<Thema 1>", "<Thema 2>", "<Thema 3>"],
  "kernaussagen": "<3-4 Sätze: Was sind die wichtigsten Punkte die diskutiert werden?>",`;

  if (userQuestion) {
    prompt += `
  "frage_analyse": {
    "bereits_diskutiert": <true oder false>,
    "relevante_kommentare": "<Welche Kommentare adressieren das Thema bereits? Kurze Zusammenfassung>",
    "empfehlung": "<Soll die Person trotzdem kommentieren? Warum / warum nicht? Was könnte sie Neues beitragen?>"
  },`;
  }

  prompt += `
  "luecken": "<Was wird NICHT diskutiert, könnte aber interessant sein? Wo fehlen Perspektiven?>",
  "formulierungshilfe": "<Formuliere einen beispielhaften, wertvollen Kommentar der gut in die Diskussion passt und echten Mehrwert bringt>"
}

${userQuestion ? `Die Person möchte folgendes kommentieren oder fragen: "${userQuestion}"` : ''}

Antworte NUR mit dem JSON-Objekt, ohne zusätzlichen Text davor oder danach.`;

  return prompt;
}

// API-Call läuft über Background Service Worker (umgeht CORS)
function callClaude(prompt) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action: 'callClaude', prompt }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (response?.success) {
        resolve(response.data);
      } else {
        reject(new Error(response?.error || 'Unbekannter Fehler'));
      }
    });
  });
}

function displayResults(analysis, totalComments) {
  let html = '';

  // Stimmung
  const s = analysis.stimmung;
  if (s) {
    html += `
      <div class="result-card">
        <h3>😊 Stimmungsbild</h3>
        <div class="sentiment-bar">
          <span class="sentiment-pill s-positive">✓ ${s.positiv}% positiv</span>
          <span class="sentiment-pill s-neutral">○ ${s.neutral}% neutral</span>
          <span class="sentiment-pill s-critical">✗ ${s.kritisch}% kritisch</span>
        </div>
        <div class="bar-track">
          <div class="bar-pos" style="width:${s.positiv}%"></div>
          <div class="bar-neu" style="width:${s.neutral}%"></div>
          <div class="bar-kri" style="width:${s.kritisch}%"></div>
        </div>
        <p>${s.zusammenfassung}</p>
      </div>`;
  }

  // Diskurs-Dynamik
  const dd = analysis.diskurs_dynamik;
  if (dd) {
    const eClass = dd.emotionalitaet === 'hoch' ? 'e-hoch' : dd.emotionalitaet === 'mittel' ? 'e-mittel' : 'e-niedrig';
    html += `
      <div class="result-card">
        <h3>📊 Diskurs-Dynamik</h3>
        <div class="dynamik-grid">
          <div class="dynamik-item">
            <div class="dynamik-label">Konsens-Niveau</div>
            <div class="dynamik-value">${dd.konsens_niveau}<span>/100</span></div>
          </div>
          <div class="dynamik-item">
            <div class="dynamik-label">Emotionalität</div>
            <div style="margin-top:6px"><span class="emotion-badge ${eClass}">${dd.emotionalitaet}</span></div>
          </div>
        </div>
        ${dd.polarisierung ? `<p style="margin-top:8px;font-size:13px;color:#555">${dd.polarisierung}</p>` : ''}
      </div>`;
  }

  // Hauptthemen
  if (analysis.hauptthemen?.length) {
    html += `
      <div class="result-card">
        <h3>💬 Hauptthemen</h3>
        <div class="tag-list">
          ${analysis.hauptthemen.map(t => `<span class="tag">${t}</span>`).join('')}
        </div>
      </div>`;
  }

  // Kernaussagen
  if (analysis.kernaussagen) {
    html += `
      <div class="result-card">
        <h3>📝 Was wird diskutiert?</h3>
        <p>${analysis.kernaussagen}</p>
      </div>`;
  }

  // Frage-Analyse
  if (analysis.frage_analyse) {
    const fa = analysis.frage_analyse;
    const icon = fa.bereits_diskutiert ? '⚠️' : '✅';
    const label = fa.bereits_diskutiert ? 'Bereits diskutiert' : 'Noch nicht diskutiert';
    html += `
      <div class="result-card">
        <h3>${icon} Deine Frage / dein Kommentar</h3>
        <p><strong>${label}</strong></p>
        ${fa.relevante_kommentare ? `<div class="answer-box">${fa.relevante_kommentare}</div>` : ''}
        ${fa.empfehlung ? `<p style="margin-top:8px">${fa.empfehlung}</p>` : ''}
      </div>`;
  }

  // Lücken
  if (analysis.luecken) {
    html += `
      <div class="result-card">
        <h3>🔍 Fehlende Perspektiven</h3>
        <p>${analysis.luecken}</p>
      </div>`;
  }

  // Formulierungshilfe
  if (analysis.formulierungshilfe) {
    html += `
      <div class="result-card">
        <h3>✍️ Kommentar-Vorlage</h3>
        <div class="answer-box" id="copyTarget">${analysis.formulierungshilfe}</div>
        <button class="btn btn-ghost" id="copyBtn" style="margin-top:10px;width:100%">📋 Kopieren</button>
      </div>`;
  }

  const copyAllHtml = `
    <div style="padding: 14px 0 0">
      <button class="btn btn-ghost" id="copyAllBtn" style="width:100%">📋 Gesamte Analyse kopieren</button>
    </div>`;
  resultsSection.innerHTML = copyAllHtml + html;

  const copyBtn = document.getElementById('copyBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const text = document.getElementById('copyTarget').textContent;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          copyBtn.textContent = '✓ Kopiert!';
          setTimeout(() => copyBtn.textContent = '📋 Kopieren', 2000);
        }).catch(() => fallbackCopy(text, copyBtn));
      } else {
        fallbackCopy(text, copyBtn);
      }
    });
  }

  const copyAllBtn = document.getElementById('copyAllBtn');
  if (copyAllBtn) {
    copyAllBtn.addEventListener('click', () => {
      const text = buildCopyText(analysis);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => {
          copyAllBtn.textContent = '✓ Analyse kopiert!';
          setTimeout(() => copyAllBtn.textContent = '📋 Gesamte Analyse kopieren', 2000);
        }).catch(() => fallbackCopy(text, copyAllBtn));
      } else {
        fallbackCopy(text, copyAllBtn);
      }
    });
  }
}

function buildCopyText(analysis) {
  const lines = [];
  const s = analysis.stimmung;

  if (s) {
    lines.push('📊 STIMMUNGSBILD');
    lines.push(`${s.positiv}% positiv · ${s.neutral}% neutral · ${s.kritisch}% kritisch`);
    lines.push(s.zusammenfassung);
    lines.push('');
  }

  const dd = analysis.diskurs_dynamik;
  if (dd) {
    lines.push('📊 DISKURS-DYNAMIK');
    lines.push(`Konsens-Niveau: ${dd.konsens_niveau}/100 · Emotionalität: ${dd.emotionalitaet}`);
    if (dd.polarisierung) lines.push(dd.polarisierung);
    lines.push('');
  }

  if (analysis.hauptthemen?.length) {
    lines.push('💬 HAUPTTHEMEN');
    lines.push(analysis.hauptthemen.map(t => `• ${t}`).join('  '));
    lines.push('');
  }

  if (analysis.kernaussagen) {
    lines.push('📝 WAS WIRD DISKUTIERT?');
    lines.push(analysis.kernaussagen);
    lines.push('');
  }

  if (analysis.frage_analyse) {
    const fa = analysis.frage_analyse;
    lines.push('🔍 DEINE FRAGE / DEIN KOMMENTAR');
    lines.push(fa.bereits_diskutiert ? 'Bereits diskutiert' : 'Noch nicht diskutiert');
    if (fa.relevante_kommentare) lines.push(fa.relevante_kommentare);
    if (fa.empfehlung) lines.push(fa.empfehlung);
    lines.push('');
  }

  if (analysis.luecken) {
    lines.push('🔎 FEHLENDE PERSPEKTIVEN');
    lines.push(analysis.luecken);
    lines.push('');
  }

  if (analysis.formulierungshilfe) {
    lines.push('✍️ KOMMENTAR-VORLAGE');
    lines.push(analysis.formulierungshilfe);
  }

  return lines.join('\n');
}

function fallbackCopy(text, btn) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  try {
    document.execCommand('copy');
    btn.textContent = '✓ Kopiert!';
    setTimeout(() => btn.textContent = '📋 Kopieren', 2000);
  } catch (err) {
    btn.textContent = '✗ Fehler beim Kopieren';
    setTimeout(() => btn.textContent = '📋 Kopieren', 2000);
  }
  document.body.removeChild(textarea);
}

function showError(msg) {
  resultsSection.innerHTML = `<div class="error-msg">❌ ${msg}</div>`;
  analyzeBtn.disabled = false;
}

function showInfo(msg) {
  resultsSection.innerHTML = `<div class="info-msg">ℹ️ ${msg}</div>`;
}
