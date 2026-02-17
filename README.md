# COGNIFY - Chrome Extension

This is a Chrome Extension, not a standalone website. It works directly inside your browser to help you understand difficult words on any webpage.

## 🚀 How to Run (Install in Chrome)

Since this is an extension, you don't use `npm run dev`. Instead, you load it into Chrome:

1.  Open Chrome and type `chrome://extensions` in the address bar.
2.  Enable **Developer mode** (toggle in the top-right corner).
3.  Click the **Load unpacked** button (top-left).
4.  Select the **COGNIFY** folder (where this file is located).

## ✅ Usage

1.  **Pin the Extension**: Click the "puzzle piece" icon in Chrome and pin **COGNIFY**.
2.  **Setup**: Click the COGNIFY icon to open the popup.
    *   (Optional) Enter your Gemini API Key.
    *   Set your preferences (Target Audience, Voice, etc.).
    *   Click "Save Settings".
3.  **Look up a word**:
    *   Go to any website (e.g., a Google Search result).
    *   **Double-click** any English text.
    *   A "Neon Tooltip" will appear with the definition.
    *   Click the speaker icon 🔊 to hear it read aloud.

## 📁 Project Structure

*   `manifest.json`: The blueprint of the extension.
*   `popup.html` / `popup.js`: The small window that appears when you click the extension icon.
*   `content_script.js`: The code that runs on websites to show the tooltip.
*   `background.js`: Runs in the background to handle API calls (Gemini).
