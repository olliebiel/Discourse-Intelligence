# Discourse Intelligence Tools

Two open-source tools for analyzing discussions, comments and reviews using AI – built by [Oliver Biel](https://www.linkedin.com/in/oliverbiel/).

**Turning noise into direction:** Sentiment analysis, discourse dynamics, topic clusters, missing perspectives and comment templates – in seconds.

Works with LinkedIn, Google Reviews, Reddit, Tripadvisor, Instagram, YouTube and more.

---

## What's inside

### 🌐 WebApp (`/webapp`)
A web-based paste-and-analyze tool. Copy any comment section, paste it in, get a full discourse analysis. Platform-agnostic and deployable on Netlify.

**Features:**
- Automatic text cleaning (removes UI noise, ads, duplicates)
- Sentiment analysis (positive / neutral / critical)
- Discourse dynamics (consensus level + emotionality)
- Main topics & key statements
- Missing perspectives
- Comment template / response suggestion
- Optional: analyze your own planned comment against the discussion

### 🔌 Chrome Extension (`/extension`)
Analyzes LinkedIn comments directly in the browser. Click the extension on any LinkedIn post with visible comments and get instant analysis.

**Features:** Same analysis as the WebApp, but reads comments directly from the LinkedIn DOM with one click.

---

## Setup

### WebApp
1. Deploy the `/webapp` folder on [Netlify](https://netlify.com) (drag & drop)
2. You need an [Anthropic API key](https://console.anthropic.com) – enter it in the app
3. Open the app, paste any discussion text, click analyze

### Chrome Extension
1. Open Chrome → `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** → select the `/extension` folder
4. Navigate to a LinkedIn post, open comments, click the extension icon

---

## Technology

- **AI:** [Anthropic Claude API](https://anthropic.com) (`claude-sonnet-4-20250514`)
- **WebApp hosting:** Netlify + Netlify Functions (API proxy)
- **Extension:** Chrome Manifest V3
- **Bring Your Own Key:** No keys are stored server-side

---

## ⚠️ Disclaimer

This software is provided as-is for educational and personal use.

**Users are solely responsible** for ensuring their use of these tools complies with the Terms of Service of any platform they interact with (LinkedIn, Google, Reddit, etc.).

The Chrome Extension reads publicly visible DOM content on LinkedIn. LinkedIn's Terms of Service prohibit automated data extraction via browser plugins. **Use at your own risk and only for personal, non-commercial purposes.**

The WebApp processes text that users manually copy and paste. It does not interact with any platform directly.

No data is stored. All analysis runs through the Anthropic API using your own API key.

---

## License

MIT License – free to use, modify and distribute. See [LICENSE](LICENSE).

---

## About

Built as a proof of concept for AI-assisted discourse intelligence. If you find it useful or have ideas, feel free to open an issue or connect on [LinkedIn](https://www.linkedin.com/in/oliverbiel/).
