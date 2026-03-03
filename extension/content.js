// content.js - läuft auf LinkedIn und liest Kommentare aus

function scrapeComments() {
  const seen = new Set();
  const comments = [];

  // Post-Text auslesen
  const postSelectors = [
    '.feed-shared-update-v2__description',
    '.update-components-text',
    '[data-test-id="main-feed-activity-card__commentary"]',
    '.feed-shared-text',
    '.update-components-text__text-view'
  ];

  let postText = '';
  for (const sel of postSelectors) {
    const el = document.querySelector(sel);
    if (el) { postText = el.innerText.trim(); break; }
  }

  // Breite Selektor-Liste für Kommentare + Replies - ALLE werden gesammelt
  const commentSelectors = [
    '.comments-comment-item__main-content',
    '.comments-comment-texteditor__content',
    '.comments-comment-item-content-body',
    '.comments-reply-item__main-content',
    '.comments-comment-item__inline-show-more-text',
    '[data-test-id="comments-comment-item__comment-content"]',
    '.feed-shared-comment__text',
    '.comments-comment-content',
  ];

  for (const sel of commentSelectors) {
    document.querySelectorAll(sel).forEach(el => {
      const text = el.innerText.trim();
      if (text && text.length > 5 && !seen.has(text)) {
        seen.add(text);
        comments.push(text);
      }
    });
  }

  // Breit-Fallback: alle Kommentar-Container durchsuchen und Text extrahieren
  if (comments.length === 0) {
    const containers = document.querySelectorAll(
      '.comments-comment-item, .comments-reply-item, [data-urn*="comment"]'
    );
    containers.forEach(container => {
      // Nur den Textinhalt des Kommentars, nicht Autor/Datum
      const textEl = container.querySelector('p, span.visually-hidden ~ span, .feed-shared-text');
      const text = (textEl || container).innerText.trim();
      if (text && text.length > 10 && !seen.has(text)) {
        seen.add(text);
        comments.push(text);
      }
    });
  }

  return { postText, comments };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'scrapeComments') {
    const data = scrapeComments();
    sendResponse(data);
  }
});
