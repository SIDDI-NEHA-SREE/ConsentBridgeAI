# ConsentBridge AI
**Understand before you sign.** A voice-first prototype that helps someone ask about a document, hear the answer, check the original clause, and rehearse what it means.

## Start in a Python virtual environment

1. Unzip this archive and open Terminal (macOS/Linux) or PowerShell (Windows) in the extracted `consentbridge` folder.
2. Run the commands for your OS. Requires Python 3.10+. The Python server has no mandatory third-party packages.

**macOS/Linux**
```bash
python3 -m venv .venv
.venv/bin/python app.py
```

**Windows PowerShell**
```powershell
py -m venv .venv
.\.venv\Scripts\python.exe app.py
```

3. Open **http://localhost:8000** in desktop Chrome, or use a compatible browser. Leave Terminal open. If port 8000 is in use, add `--port 8080` and open `http://localhost:8080`. Press Ctrl+C in Terminal to stop it. Do **not** open the HTML file directly.

## Three-minute judge demo

1. Load **Fictional loan sample**. Show that it is not a real lending offer. Choose English, Telugu, or Hindi.
2. With **Dictation → Wispr Flow** selected, click **Flow** next to the question field. Hold your Flow shortcut on your Mac and ask **“What is the late penalty?”** or **“ఆలస్య రుసుము ఎంత?”**, then release. Review the text inserted by the installed Flow app and click **Ask**. The answer points to **Clause 5**. Click **Read aloud** if your browser blocks autoplay.
3. Ask **“What if I miss three payments?”**. The app separates ₹28,809 in unpaid installments from the ₹1,500 late fee, for ₹30,309 combined under the sample assumptions.
4. Open **Teach-back → Start teach-back**, then use **Flow** beside the answer field to dictate **“Nothing.”** Review the inserted text and select **Check**. The app explains the ₹500-per-missed-payment fee and asks a different question about two missed installments. Answer **“One thousand rupees.”**
5. Open **Report**, show both attempts and download the report. Highlight that it does not certify consent.

For a real upload demonstration, use the included fictional two-page PDF. The late fee should be cited on page 2. For the OCR demo enable the checkbox and upload `examples/sample-scan.png` after installing Tesseract.

## Make the microphone and playback work

**Wispr Flow** is the default input mode. Keep your installed Flow desktop app running and signed in to your existing Pro account. No separate key or login goes into ConsentBridge.

1. Click **Flow** beside the question or answer. It puts the cursor in that field; it does not start recording.
2. Hold your configured Flow push-to-talk shortcut, speak, then release. The default is **Fn** on Mac, **Ctrl + Option** on Macs without an Apple Fn key, or **Ctrl + Windows** on Windows. Custom shortcuts take precedence.
3. Let Flow insert the transcript, review it, then click **Ask** or **Check**. To dictate in Telugu or Hindi, set the language in **Wispr Flow → Settings → General → My languages**. The language in ConsentBridge controls its answers and voice playback independently.

If nothing appears, first test Flow in a normal text field. Confirm Flow is signed in and has the required microphone and accessibility permissions, and that the cursor stays in ConsentBridge when you release the shortcut. If Flow has captured the text but it wasn't inserted, use Flow’s History to copy it back into the field. Flow handles the recording and transcription; ConsentBridge receives only the text that is inserted. The browser cannot launch Flow’s recording shortcut, detect your plan, or reliably tell an inserted transcript from typed or pasted text. No private Wispr API or tokens are used. See [Wispr’s official shortcut guide](https://docs.wisprflow.ai/articles/6409258247-starting-your-first-dictation) and [language settings](https://docs.wisprflow.ai/articles/3191899797-Use-Flow-with-multiple-languages).

**Browser microphone** is the fallback if Flow is unavailable. Browser recognition support, network requirements and installed playback voices vary. You can always type into the same field. **Read aloud with** is a separate setting: the default uses browser/system synthesis and a compatible installed voice.

**Azure Voice** is an optional alternative with explicit Telugu, Hindi and Indian English locales. In a new terminal, set your own Microsoft Azure Speech resource key and region, then restart the server:

```bash
export AZURE_SPEECH_REGION="your-region"
read -rsp 'Azure Speech key: ' AZURE_SPEECH_KEY; echo
export AZURE_SPEECH_KEY
.venv/bin/python app.py
```

The Bash `read` command above avoids putting the key directly in shell history; run it in Bash. In PowerShell, you can use `$env:AZURE_SPEECH_REGION = 'your-region'` and `$env:AZURE_SPEECH_KEY = (Read-Host 'Azure Speech key' -MaskInput)` (PowerShell 7.2+) before starting the app. Do not commit or share keys.

Choose **Azure microphone** as the dictation source if you want it to transcribe, or keep **Wispr Flow** and select **Azure voice** only for read-aloud. Click the microphone to record, then again to finish; recording also stops automatically after about 26 seconds. The browser records mono audio, converts it to 16 kHz PCM WAV and sends it to the app. The server calls Microsoft for transcription. Text you ask it to read is sent to Microsoft for playback. Key and region are never exposed to the page. Azure requests require network access and may incur usage charges.

Your Flow Pro account handles input dictation in Wispr mode; it does not supply an Azure Speech key or read-aloud. If your hackathon requires showing how you used Flow while developing, also record yourself dictating an actual coding prompt in your editor and reviewing the resulting change. The app demo shows a separate use: dictating a user question and a teach-back answer.

## PDF, OCR and optional local AI

- **Text PDFs:** install Poppler, or install the optional Python parser in the virtual environment with `.venv/bin/python -m pip install -r requirements.txt` (Windows: `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`). TXT files and the in-app sample need neither.
- **Scans and photos:** install Tesseract and ensure it is on PATH. For scanned PDFs install Poppler as well. English OCR needs `eng`, Telugu `tel`, and Hindi `hin`; check `tesseract --list-langs`. On macOS, Homebrew can install these with `brew install poppler tesseract tesseract-lang`. On Ubuntu, the corresponding packages are `poppler-utils tesseract-ocr tesseract-ocr-eng tesseract-ocr-tel tesseract-ocr-hin`. Upload limit: 8 MB, first 25 PDF pages, up to five OCR pages and 180 extracted passages. OCR excerpts are labeled for verification.
- **Your own documents:** by default, the app retrieves and reads source excerpts. The upload flow is not an automatic translator. If your own local Ollama server and multilingual chat model are installed, set `CONSENTBRIDGE_OLLAMA_MODEL` to its exact installed tag before starting. The app sends selected source passages to the fixed loopback endpoint `127.0.0.1:11434`. Use a **local** model, not a cloud-backed tag. Outputs are labeled as drafts. Citations only identify supplied passages; they do not guarantee the model interpreted them correctly. On provider failure, the app falls back to source excerpts.
- **Teach-back:** the built-in fictional late-fee question is automatically checked against a narrow numerical rubric. Unsupported or ambiguous answers are not accepted as correct. Uploaded documents use self-review against a selected source excerpt, not unvalidated AI grading.

## Verification

```bash
.venv/bin/python -m unittest discover -s tests -v
```

The Python suite covers the sample calculation, citations, correction, uncertainty, upload, real PDF extraction and local English OCR where installed, plus simulated Azure request/response contracts. The optional Chromium test is in `tests/browser.cjs`; it uses a synthetic microphone input and stubbed provider responses, not a live voice account. Before a live presentation, test your actual microphone, language recognition and playback on the presenting computer. Capture a short backup walkthrough if allowed by the submission rules.

## Design and privacy

`app.py` → local HTTP + bounded file extraction / optional speech and local model adapters.  
`engine.py` → clause retrieval, fictional calculations, adaptive fee rubric.  
`static/` → responsive browser UI, mic capture, transcript review and report export.

The local server binds to loopback by default. Uploaded bytes are processed in memory or short-lived local temp files, and the session is retained in the current page only. **Clear document and session** resets the UI. Downloading a report intentionally saves a file on your device. Wispr Flow performs dictation in its cloud; see its [privacy controls](https://docs.wisprflow.ai/articles/3467817258-security-and-compliance-faq). Browser speech may be processed by your browser / OS provider; Azure mode sends mic recordings and text selected for playback to Microsoft. Use fictional data at demos. This prototype has no user accounts or production deployment controls; do not expose it to the internet or use it to handle confidential records without a proper security and privacy review.

This is a comprehension aid, not legal, medical or financial advice. It does not approve signing, make decisions on behalf of a person, or certify consent.

References: [Azure Speech recognition REST](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-speech-to-text-short) · [Azure Speech locales](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support).

If Node.js is installed, run `node tests/frontlogic.cjs` for a browser-independent check of the JavaScript logic against the real local API. The check covers Flow-mode keyboard focus and insertion into both fields, without opening a browser microphone. A real Flow desktop session on a supported device is still required to verify live dictation. Browser voice callbacks are simulated in the check. To use the optional full browser test, install Playwright and Chromium as described at the top of `tests/browser.cjs`.
