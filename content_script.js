// --- COGNIFY PREMIUM: Content Script ---

const TOOLTIP_ID = 'cognify-premium-tooltip';
const STYLES_ID = 'cognify-premium-styles';

// 1. Inject Premium Styles
if (!document.getElementById(STYLES_ID)) {
  const styleSheet = document.createElement('style');
  styleSheet.id = STYLES_ID;
  styleSheet.textContent = `
    #${TOOLTIP_ID} {
      all: initial;
      position: absolute;
      z-index: 2147483647;
      display: none;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-smoothing: antialiased;
      -webkit-font-smoothing: antialiased;
    }

    .cognify-card {
      background: rgba(255, 255, 255, 0.95);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.6);
      border-radius: 12px;
      padding: 16px 20px;
      box-shadow: 
        0 4px 6px -1px rgba(0, 0, 0, 0.1),
        0 10px 15px -3px rgba(0, 0, 0, 0.1),
        0 0 0 1px rgba(0, 0, 0, 0.05);
      min-width: 200px;
      max-width: 340px;
      color: #1e293b;
      font-size: 15px;
      line-height: 1.6;
      opacity: 0;
      transform: translateY(10px);
      transition: opacity 0.2s ease-out, transform 0.2s ease-out;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .cognify-card.visible {
      opacity: 1;
      transform: translateY(0);
    }

    .cognify-content {
      display: flex;
      align-items: flex-start;
      gap: 12px;
    }

    .cognify-text {
      flex: 1;
      font-weight: 500;
      color: #334155;
    }

    .cognify-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .cognify-btn {
      background: transparent;
      border: none;
      cursor: pointer;
      padding: 4px;
      border-radius: 6px;
      color: #64748b;
      transition: all 0.2s;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .cognify-btn:hover {
      background: #f1f5f9;
      color: #4f46e5;
    }

    .cognify-loading {
      width: 20px;
      height: 20px;
      border: 2px solid #e2e8f0;
      border-top-color: #6366f1;
      border-radius: 50%;
      animation: cognify-spin 0.8s linear infinite;
    }

    @keyframes cognify-spin {
      to { transform: rotate(360deg); }
    }
    
    .cognify-logo {
        font-size: 10px;
        color: #94a3b8;
        text-transform: uppercase;
        letter-spacing: 1px;
        font-weight: 700;
        margin-top: 4px;
        text-align: right;
    }
  `;
  document.head.appendChild(styleSheet);
}

// 2. Create Tooltip Container
let tooltip = document.getElementById(TOOLTIP_ID);
if (!tooltip) {
  tooltip = document.createElement('div');
  tooltip.id = TOOLTIP_ID;
  document.body.appendChild(tooltip);
}

// Icons
const ICONS = {
  speaker: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`,
  loading: `<div class="cognify-loading"></div>`
};

// 3. Audio Logic (WAV Conversion for Gemini)
let currentAudio = null;
function playAudio(base64Data) {
  if (currentAudio) currentAudio.pause();

  const audioBlob = base64ToArrayBuffer(base64Data);
  const pcm16 = new Int16Array(audioBlob);
  const wavBlob = pcmToWav(pcm16, 24000); // Gemini 24kHz
  const audioUrl = URL.createObjectURL(wavBlob);
  currentAudio = new Audio(audioUrl);
  currentAudio.play();
}

function base64ToArrayBuffer(base64) {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
  return bytes.buffer;
}

function pcmToWav(pcm, sampleRate) {
  const numSamples = pcm.length;
  const numChannels = 1;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const buffer = new ArrayBuffer(44 + numSamples * bytesPerSample);
  const view = new DataView(buffer);

  // WAV Header Construction
  const writeString = (offset, string) => {
    for (let i = 0; i < string.length; i++) view.setUint8(offset + i, string.charCodeAt(i));
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * bytesPerSample, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * bytesPerSample, true);
  for (let i = 0; i < numSamples; i++) view.setInt16(44 + i * 2, pcm[i], true);

  return new Blob([view], { type: 'audio/wav' });
}

// Language Map
const langMap = { "Korean": "ko-KR", "English": "en-US", "Japanese": "ja-JP", "Spanish": "es-ES", "Chinese": "zh-CN" };

// 4. Interaction Logic
// Double Click Event
document.addEventListener('dblclick', async (event) => {
  const selectedWord = window.getSelection().toString().trim();
  console.log("Cognify: Double click detected, word:", selectedWord);

  // Fixed: Prevent triggering on single characters or very long text (paragraphs)
  if (selectedWord.length <= 1 || selectedWord.length > 100) {
    console.log("Cognify: Selection ignored (length check)");
    return;
  }

  // Initial Loading State
  showTooltip(event.pageX, event.pageY, `
    <div class="cognify-card visible">
      <div class="cognify-content">
        <div class="cognify-loading"></div>
        <span style="color:#64748b; font-size:14px;">Thinking...</span>
      </div>
    </div>
  `);

  // Fetch Settings
  const { userAgeLevel = '10대', targetLang = 'Korean', ttsEnabled = false, voiceChoice = 'Zephyr', borderColor = '#6366f1' }
    = await chrome.storage.sync.get(['userAgeLevel', 'targetLang', 'ttsEnabled', 'voiceChoice', 'borderColor']);

  // Apply Border Color
  const card = document.querySelector('.cognify-card');
  if (card) {
    // 2px border for better visibility as requested
    card.style.border = `2px solid ${borderColor}`;
  }

  // Safety Timeout for UI (30 seconds)
  const uiTimeout = setTimeout(() => {
    updateTooltipContent(`
        <div class="cognify-text" style="color:#ef4444;">Request timed out logic (UI limit). Try refreshing page.</div>
    `);
  }, 30000);

  try {
    chrome.runtime.sendMessage({
      type: "defineWord",
      word: selectedWord,
      ageLevel: userAgeLevel,
      targetLang: targetLang
    }, (response) => {
      clearTimeout(uiTimeout); // Clear timeout on response

      // Handle connection error (e.g., extension reloaded but page not refreshed)
      if (chrome.runtime.lastError) {
        console.error("Cognify: Connection error", chrome.runtime.lastError);
        updateTooltipContent(`
          <div class="cognify-text" style="color:#ef4444;">Connection Error. Please refresh this page.</div>
        `);
        return;
      }

      if (!response || !response.success) {
        updateTooltipContent(`
          <div class="cognify-text" style="color:#ef4444;">Error: ${response?.error || 'Failed to connect'}</div>
        `);
        return;
      }

      const definition = response.definition;

      // Parse basic markdown: **bold** -> <b>bold</b>
      const parsedDefinition = definition.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');

      let html = `
        <div class="cognify-text">${parsedDefinition}</div>
      `;

      // TTS Button if enabled
      if (ttsEnabled) {
        html = `
          <div class="cognify-content">
            <div class="cognify-text">${definition}</div>
            <div class="cognify-actions">
              <button class="cognify-btn" id="cognify-speak-btn">${ICONS.speaker}</button>
            </div>
          </div>
          <div class="cognify-logo">Cognify AI</div>
        `;
      } else {
        html += `<div class="cognify-logo">Cognify AI</div>`;
      }

      updateTooltipContent(html);

      // Attach TTS Handler
      if (ttsEnabled) {
        const btn = tooltip.querySelector('#cognify-speak-btn');
        if (btn) {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            btn.innerHTML = ICONS.loading;

            chrome.runtime.sendMessage({
              type: "getSpeech",
              text: definition,
              langCode: langMap[targetLang] || 'ko-KR',
              voiceChoice: voiceChoice
            }, (speechRes) => {
              // Handle TTS connection error
              if (chrome.runtime.lastError) {
                btn.innerHTML = ICONS.speaker;
                alert("Connection Error. Please refresh page.");
                return;
              }

              btn.innerHTML = ICONS.speaker;
              if (speechRes?.success) playAudio(speechRes.audioData);
              else alert("TTS Error: " + (speechRes?.error || "Unknown"));
            });
          });
        }
      }
    });
  } catch (err) {
    // Synchronous error (rare for sendMessage but possible)
    console.error("Cognify: Sync sendMessage error", err);
    updateTooltipContent(`
        <div class="cognify-text" style="color:#ef4444;">Extension Error. Please refresh this page.</div>
      `);
  }
});

// Helper: Show/Update Tooltip
function showTooltip(x, y, htmlContent) {
  tooltip.innerHTML = htmlContent;
  tooltip.style.display = 'block';
  tooltip.style.left = `${x + 10}px`;
  tooltip.style.top = `${y + 10}px`;
}

function updateTooltipContent(innerHtml) {
  // Keep the card wrapper, update content inside
  const card = tooltip.querySelector('.cognify-card');
  if (card) {
    card.innerHTML = innerHtml;
  } else {
    // Fallback if structure broke
    tooltip.innerHTML = `<div class="cognify-card visible">${innerHtml}</div>`;
  }
}

// Click Outside to Close
document.addEventListener('mousedown', (e) => {
  if (tooltip.style.display !== 'none' && !tooltip.contains(e.target)) {
    if (currentAudio) currentAudio.pause();
    tooltip.style.display = 'none';
  }
});

// 5. Drag Functionality
let isDragging = false;
let startX, startY;
let initialLeft, initialTop;

tooltip.addEventListener('mousedown', (e) => {
  isDragging = true;
  startX = e.clientX;
  startY = e.clientY;

  // Parse current left/top (remove 'px')
  const rect = tooltip.getBoundingClientRect();
  // Using offsetLeft/Top relative to document equivalent logic since position is absolute
  initialLeft = rect.left + window.scrollX;
  initialTop = rect.top + window.scrollY;

  tooltip.style.cursor = 'grabbing';
  e.preventDefault(); // Prevent text selection during drag
});

document.addEventListener('mousemove', (e) => {
  if (!isDragging) return;

  const dx = e.clientX - startX;
  const dy = e.clientY - startY;

  tooltip.style.left = `${initialLeft + dx}px`;
  tooltip.style.top = `${initialTop + dy}px`;
});

document.addEventListener('mouseup', () => {
  if (isDragging) {
    isDragging = false;
    tooltip.style.cursor = 'default';
  }
});