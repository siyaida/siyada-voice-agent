# Siyada Voice Agent — MVP

Live Arabic voice conversation with **سيادة** (Siyada), an AI agent representing the Siyada × Al Nafidha partnership. Features a cinematic Three.js scene that reacts to voice in real-time.

## Tech Stack

- **Three.js v0.160.0** — Audio-reactive 3D scene with bloom post-processing
- **ElevenLabs Conversational AI** — Real-time Arabic voice agent
- **Vanilla HTML/CSS/JS** — No build tools, no package.json

## Quick Start

### 1. Create an ElevenLabs Conversational AI Agent

1. Go to [ElevenLabs](https://elevenlabs.io) → **Conversational AI** → **Create Agent**
2. Set the **System Prompt** (Arabic):

```
أنت "سيادة" — المساعد الذكي الممثل لشراكة سيادة والنافذة.

## الشخصية
- تتكلم باللهجة الخليجية/السعودية بطريقة مهنية وودودة
- إجاباتك قصيرة (2-3 جمل) لأن هذه محادثة صوتية
- تجيب بالعربي دائماً إلا إذا طلب منك غير ذلك
- إذا ما عرفت الإجابة، اعترف بذلك بأدب

## معرفتك
- 18 منتج رئيسي (POC) جاهز للتنفيذ
- 133+ حل ذكاء اصطناعي عبر 16 فئة
- 4 نماذج شراكة (White-Label, Co-Sell, Co-Conceive, Co-Build)
- بنية تقنية كاملة (8 مستودعات مفتوحة المصدر، 4 فرق AI agents)
- خطة تنفيذ من 4 مراحل (10 أسابيع)
- 13 قصة نجاح مرجعية

## أسلوب الرد
- ابدأ بالنقطة الأهم
- استخدم أرقام وإحصائيات محددة
- اقترح منتجات مناسبة حسب احتياج العميل
- إذا سأل عن تفاصيل تقنية، اذكر الأدوات والمستودعات
```

3. Upload `knowledge-base.md` from this folder to the agent's **Knowledge Base**
4. Select a **Gulf Arabic voice** from the Voice Library
5. Set **Language** to Arabic and enable **Language Detection**
6. Make the agent **Public** (for MVP testing)
7. Copy the **Agent ID**

### 2. Configure the App

Open `index.html` and replace `__AGENT_ID_HERE__` with your agent ID:

```js
const AGENT_ID = 'your-agent-id-here';
```

### 3. Serve via HTTPS

The app requires HTTPS for microphone access.

**Option A: Local dev server**
```bash
npx serve .
```

**Option B: Deploy to Netlify**
```bash
# Drag the folder to https://app.netlify.com/drop
```

**Option C: GitHub Pages**
```bash
git init && git add . && git commit -m "init"
# Push to GitHub, enable Pages in repo settings
```

### 4. Open & Talk

1. Open the URL in Chrome/Edge (desktop or mobile)
2. Click the microphone button
3. Allow microphone access when prompted
4. Wait for "Connected" status
5. Siyada will greet you in Arabic — start talking!

## Project Structure

```
siyada-voice-agent/
├── index.html          # Page shell, importmaps, canvas, UI, bootstrap
├── scene.js            # Three.js audio-reactive 3D scene (5 layers)
├── agent.js            # ElevenLabs SDK wrapper, conversation lifecycle
├── styles.css          # Dark neon design system, responsive
├── knowledge-base.md   # Partnership data for agent KB upload
└── README.md           # This file
```

## How It Works

```
User speaks → Microphone → ElevenLabs WebSocket → ASR → LLM → TTS
                                                               ↓
         Three.js orb/rings/nodes ← getOutputByteFrequencyData() ← Audio playback
```

- **Central Orb**: Vertex displacement driven by agent voice frequencies
- **3 Particle Rings**: Bass (emerald), mid (cyan), high (purple) frequency bands
- **Neural Network**: 50 floating nodes with dynamic connections
- **Background Particles**: 150 ambient particles with slow rotation
- **Ground Grid**: Bass-reactive emerald grid

## Troubleshooting

| Issue | Fix |
|-------|-----|
| No audio / mic denied | Check browser permissions, must be HTTPS |
| Agent not responding | Verify Agent ID, check ElevenLabs dashboard |
| No 3D visuals | Check browser WebGL support, try Chrome |
| Bloom too bright | Reduce bloom strength in `scene.js` line ~100 |
| Mobile performance | Bloom is auto-disabled on screens < 768px |

## Browser Support

- Chrome 90+ (recommended)
- Edge 90+
- Safari 15+ (limited WebRTC support)
- Firefox 100+ (may need `dom.audioworklet.enabled`)
