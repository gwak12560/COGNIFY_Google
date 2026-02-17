// --- COGNIFY BACKGROUND SERVICE (Multi-Provider Edition) ---

// --- Configuration & Constants ---
const DEFAULT_PROVIDER = "gemini";
const DEFAULT_GEMINI_KEY = "AIzaSyByScrHwCwA1mBRD7cT1KUGbPktOog-oxQ"; // Placeholder
const GEMINI_MODEL = "gemini-pro"; // Switched to stable model
const OPENAI_MODEL = "gpt-4o-mini";

// --- Provider Strategy Pattern ---

class LLMProvider {
  constructor(apiKey) {
    this.apiKey = apiKey;
  }

  async defineWord(word, ageLevel, targetLang) {
    throw new Error("Method 'defineWord' must be implemented.");
  }

  async generateSpeech(text, voice) {
    throw new Error("Method 'generateSpeech' must be implemented.");
  }
}

class GeminiProvider extends LLMProvider {
  async defineWord(word, ageLevel, targetLang) {
    const key = this.apiKey || DEFAULT_GEMINI_KEY;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${key}`;
    const prompt = `"${word}"(이)라는 단어를 "${ageLevel}" 수준의 사용자가 이해하게 "${targetLang}"(으)로 한 문장으로 설명해.`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000); // 25s Timeout

    try {
      let response;
      try {
        response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
          signal: controller.signal
        });
      } catch (fetchErr) {
        if (fetchErr.name === 'AbortError') throw new Error("Request Time out (25s limit)");
        throw new Error("Network Error: " + fetchErr.message);
      }

      // Auto-Discovery Fallback for 404 (Model Not Found) or 400 (Bad Request - typically model mismatch)
      if (response.status === 404 || response.status === 400) {
        console.warn("Gemini Model 404/400, attempting auto-discovery of available models...");

        const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`;
        const listRes = await fetch(listUrl, { signal: controller.signal });

        if (listRes.ok) {
          const listData = await listRes.json();
          // Find first model that supports generateContent
          const validModel = listData.models?.find(m =>
            m.supportedGenerationMethods?.includes("generateContent") &&
            (m.name.includes("gemini") || m.name.includes("flash"))
          );

          if (validModel) {
            const cleanModelName = validModel.name.replace("models/", "");
            const fallbackUrl = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModelName}:generateContent?key=${key}`;

            response = await fetch(fallbackUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
              signal: controller.signal
            });
          }
        }
      }

      clearTimeout(timeoutId);

      if (!response.ok) {
        let errorMsg = `Error ${response.status}`;
        try {
          const errorBody = await response.json();
          if (errorBody.error && errorBody.error.message) {
            errorMsg += ": " + errorBody.error.message;
          }
        } catch (e) { /* ignore json parse error */ }

        if (response.status === 400 || response.status === 403) {
          throw new Error("API Key Invalid. Check Settings. Details: " + errorMsg);
        }
        throw new Error(errorMsg);
      }

      const data = await response.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "No definition found.";
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }

  async generateSpeech(text, voice) {
    const key = this.apiKey || DEFAULT_GEMINI_KEY;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${key}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Read this aloud: ${text}` }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice || "Zephyr" } }
          }
        }
      })
    });

    if (!response.ok) throw new Error("Gemini TTS Request Failed");
    const data = await response.json();
    const audioData = data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!audioData) throw new Error("No audio data received from Gemini");
    return audioData;
  }
}

class OpenAIProvider extends LLMProvider {
  async defineWord(word, ageLevel, targetLang) {
    if (!this.apiKey) throw new Error("OpenAI API Key is required.");

    const url = "https://api.openai.com/v1/chat/completions";
    const prompt = `Explain the word "${word}" for a "${ageLevel}" level audience in "${targetLang}" in one sentence.`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        messages: [{ role: "user", content: prompt }]
      })
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(`OpenAI Error: ${err.error?.message || response.status}`);
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim() || "No definition found.";
  }

  async generateSpeech(text, voice) {
    if (!this.apiKey) throw new Error("OpenAI API Key is required.");
    const url = "https://api.openai.com/v1/audio/speech";

    // OpenAI Voices: alloy, echo, fable, onyx, nova, shimmer
    // Mapping generic voices if necessary, or pass through
    const valididx = ["alloy", "echo", "fable", "onyx", "nova", "shimmer"].indexOf(voice.toLowerCase());
    const openaiVoice = valididx >= 0 ? voice.toLowerCase() : "alloy";

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: "tts-1",
        input: text,
        voice: openaiVoice
      })
    });

    if (!response.ok) throw new Error("OpenAI TTS Failed");

    const arrayBuffer = await response.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
}

class ChromeAIProvider extends LLMProvider {
  async checkAvailability() {
    if (!self.ai || !self.ai.languageModel) {
      throw new Error("Chrome Built-in AI is not available. Please enable it in chrome://flags.");
    }
    const capabilities = await self.ai.languageModel.capabilities();
    if (capabilities.available === "no") {
      throw new Error("Chrome Built-in AI is available but not usable (downloading?).");
    }
  }

  async defineWord(word, ageLevel, targetLang) {
    await this.checkAvailability();
    // Create a new session implementation
    const session = await self.ai.languageModel.create({
      systemPrompt: `You are a helpful dictionary assistant. Explain words simply.`
    });

    const prompt = `Explain the word "${word}" for a "${ageLevel}" level audience in "${targetLang}" in one sentence.`;
    const result = await session.prompt(prompt);
    session.destroy();
    return result.trim();
  }

  async generateSpeech(text, voice) {
    // Chrome Built-in AI currently focuses on Text, not Speech-to-Audio generation directly 
    // in the simpler Geminin Nano standard API typically available.
    // Fallback to Web Speech API or return error.
    // Since this is background script, Web Speech API (speechSynthesis) is NOT available directly.
    // We will throw error suggesting to use standard TTS or another provider.
    throw new Error("Chrome Built-in AI does not support TTS generation yet.");
  }
}


// --- Main Service Logic ---

async function getProvider() {
  const result = await chrome.storage.sync.get(['provider', 'apiKey']);
  const providerType = result.provider || DEFAULT_PROVIDER;
  const apiKey = result.apiKey;

  switch (providerType) {
    case 'openai': return new OpenAIProvider(apiKey);
    case 'chrome': return new ChromeAIProvider(null);
    case 'gemini':
    default: return new GeminiProvider(apiKey);
  }
}

// 1. Initialization
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "cognify-define",
    title: "Cognify: Explain '%s'",
    contexts: ["selection"]
  });
  chrome.tabs.create({ url: "welcome.html" });
});

// 2. Context Menu
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "cognify-define" && info.selectionText) {
    chrome.tabs.sendMessage(tab.id, {
      type: "triggerTooltip",
      word: info.selectionText
    });
  }
});

// 3. Command
chrome.commands.onCommand.addListener((command) => {
  if (command === "define-word") {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      chrome.tabs.sendMessage(tabs[0].id, { type: "triggerTooltipFromSelection" });
    });
  }
});

// 4. Message Handler
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "defineWord") {
    handleDefineWord(request).then(sendResponse);
    return true; // Keep channel open
  } else if (request.type === "getSpeech") {
    handleGetSpeech(request).then(sendResponse);
    return true; // Keep channel open
  }
});

async function handleDefineWord(request) {
  try {
    const provider = await getProvider();
    const definition = await provider.defineWord(request.word, request.ageLevel, request.targetLang);

    saveToHistory(request.word, definition);
    return { success: true, definition };
  } catch (e) {
    console.error("Definition Error:", e);
    return { success: false, error: e.message };
  }
}

async function handleGetSpeech(request) {
  try {
    const provider = await getProvider();
    const audioData = await provider.generateSpeech(request.text, request.voiceChoice);
    return { success: true, audioData };
  } catch (e) {
    console.error("Speech Error:", e);
    return { success: false, error: e.message };
  }
}

// --- History ---
async function saveToHistory(word, definition) {
  const item = {
    word,
    definition: definition.substring(0, 60) + (definition.length > 60 ? "..." : ""),
    date: new Date().toLocaleDateString()
  };

  const data = await chrome.storage.local.get(['wordHistory']);
  let history = data.wordHistory || [];

  history = history.filter(h => h.word !== word);
  history.unshift(item);
  if (history.length > 50) history.pop();

  chrome.storage.local.set({ wordHistory: history });
}