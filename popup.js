document.addEventListener('DOMContentLoaded', () => {
  const saveButton = document.getElementById('save-button');
  const ageSelect = document.getElementById('age-select');
  const langSelect = document.getElementById('lang-select');
  const voiceSelect = document.getElementById('voice-select');
  const ttsEnable = document.getElementById('tts-enable');
  const apiKeyInput = document.getElementById('api-key');
  const providerSelect = document.getElementById('provider-select');
  const apiKeyGroup = document.getElementById('api-key-group');
  const status = document.getElementById('status');
  const historyContainer = document.getElementById('history-container');

  // --- Tab Logic ---
  const tabs = document.querySelectorAll('.tab-btn');
  const contents = document.querySelectorAll('.tab-content');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      // Remove active from all
      tabs.forEach(t => t.classList.remove('active'));
      contents.forEach(c => c.classList.remove('active'));

      // Add active to current
      tab.classList.add('active');
      document.getElementById(tab.dataset.tab).classList.add('active');

      // Load history if clicked
      if (tab.dataset.tab === 'history') loadHistory();
    });
  });

  // --- UI Update Logic ---
  function updateUIState() {
    const provider = providerSelect.value;
    if (provider === 'chrome') {
      apiKeyGroup.style.display = 'none';
    } else {
      apiKeyGroup.style.display = 'block';
      if (provider === 'openai') {
        apiKeyInput.placeholder = "sk-... (OpenAI Key)";
      } else {
        apiKeyInput.placeholder = "AIza... (Gemini Key)";
      }
    }
  }

  providerSelect.addEventListener('change', updateUIState);

  const borderColorPicker = document.getElementById('border-color-picker');
  const borderColorValue = document.getElementById('border-color-value');

  // Update text when color changes
  borderColorPicker.addEventListener('input', (e) => {
    borderColorValue.textContent = e.target.value;
  });

  // --- Load Settings ---
  chrome.storage.sync.get(['userAgeLevel', 'targetLang', 'voiceChoice', 'ttsEnabled', 'apiKey', 'provider', 'borderColor'], (result) => {
    if (result.userAgeLevel) ageSelect.value = result.userAgeLevel;
    if (result.targetLang) langSelect.value = result.targetLang;
    if (result.voiceChoice) voiceSelect.value = result.voiceChoice;
    if (result.ttsEnabled) ttsEnable.checked = true;
    if (result.apiKey) apiKeyInput.value = result.apiKey;
    if (result.provider) providerSelect.value = result.provider;

    // Load Border Color
    if (result.borderColor) {
      borderColorPicker.value = result.borderColor;
      borderColorValue.textContent = result.borderColor;
    }

    updateUIState();
  });

  // --- Save Settings ---
  saveButton.addEventListener('click', () => {
    const originalText = saveButton.textContent;
    saveButton.textContent = 'Saving...';
    saveButton.disabled = true;

    const settings = {
      userAgeLevel: ageSelect.value,
      targetLang: langSelect.value,
      voiceChoice: voiceSelect.value,
      ttsEnabled: ttsEnable.checked,
      apiKey: apiKeyInput.value.trim(),
      provider: providerSelect.value,
      borderColor: borderColorPicker.value
    };

    chrome.storage.sync.set(settings, () => {
      status.textContent = 'Settings saved successfully!';
      saveButton.textContent = 'Saved!';

      setTimeout(() => {
        status.textContent = '';
        saveButton.textContent = originalText;
        saveButton.disabled = false;
      }, 1500);
    });
  });

  // --- History Logic ---
  function loadHistory() {
    chrome.storage.local.get(['wordHistory'], (result) => {
      const history = result.wordHistory || [];
      renderHistory(history);
    });
  }

  function renderHistory(items) {
    historyContainer.innerHTML = '';

    if (items.length === 0) {
      historyContainer.innerHTML = '<div class="empty-history">No words looked up yet.</div>';
      return;
    }

    const ul = document.createElement('ul');
    ul.className = 'history-list';

    items.forEach(item => {
      const li = document.createElement('li');
      li.className = 'history-item';

      const headerDiv = document.createElement('div');
      headerDiv.className = 'history-word';
      headerDiv.innerHTML = `${escapeHtml(item.word)} <span style="font-size:10px;color:#94a3b8;font-weight:400;float:right;margin-top:2px;">${item.date}</span>`;

      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'history-delete-btn';
      deleteBtn.innerHTML = '&times;';
      deleteBtn.title = 'Delete';
      deleteBtn.onclick = (e) => {
        e.stopPropagation(); // Prevent potentially triggering other events
        deleteHistoryItem(item.word);
      };

      headerDiv.appendChild(deleteBtn);

      const defDiv = document.createElement('div');
      defDiv.className = 'history-def';
      defDiv.innerHTML = escapeHtml(item.definition);

      li.appendChild(headerDiv);
      li.appendChild(defDiv);
      ul.appendChild(li);
    });

    historyContainer.appendChild(ul);
  }

  function deleteHistoryItem(word) {
    chrome.storage.local.get(['wordHistory'], (result) => {
      let history = result.wordHistory || [];
      history = history.filter(h => h.word !== word);

      chrome.storage.local.set({ wordHistory: history }, () => {
        renderHistory(history);
      });
    });
  }

  function escapeHtml(text) {
    if (!text) return "";
    return text.replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
});