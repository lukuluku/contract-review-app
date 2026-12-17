# Contract Review

A simple web page for asking questions about a PDF contract. Upload a contract, see it on the left, and chat with an AI reviewer on the right.

## Key features

- **Upload a PDF contract** by dragging it in or browsing your files (PDF only).
- **Live preview** of the contract next to the chat, with a "Replace file" button.
- **Ask questions in plain language**; the contract is indexed once on upload (ingestion webhook), then each question is sent to a chat webhook (e.g. n8n workflows).
- **Answers with evidence**: each reply shows the answer, the quoted **citations** from the contract, and the **reasoning** behind it.
- **Clear error messages** if the file isn't a PDF or the server can't be reached.
- **Private by design**: the webhook addresses live in `config.js`, which is kept out of GitHub.

## Run it locally

No install or build step is needed. It is plain HTML, CSS and JavaScript.

1. **Download the project**

   ```bash
   git clone https://github.com/lukuluku/contract-review-app.git
   cd contract-review-app
   ```

2. **Add your webhook addresses.** Copy the example file, then open `config.js` and replace the placeholders with your ingestion and chat webhook URLs:

   ```bash
   cp config.example.js config.js
   ```

3. **Start a local server** (requires Python, which is already on most Macs):

   ```bash
   python3 -m http.server 8000
   ```

4. **Open** <http://localhost:8000> in your browser, upload a PDF, and start asking questions.

> Tip: you can also open `index.html` directly in a browser, but running the small server above is more reliable.

## Webhook format

**Ingestion webhook** — on upload, the page sends a `POST` (form data) with the PDF once:

| Field  | Content      |
| ------ | ------------ |
| `data` | the PDF file |

A 2xx response means indexing succeeded; chat stays disabled until then. The backend assumes one shared contract at a time (each upload replaces the previous one).

**Chat webhook** — for each question, the page sends a `POST` (form data) with:

| Field     | Content            |
| --------- | ------------------ |
| `message` | the user's question |

The chat webhook is expected to return JSON:

```json
{
  "response": "The answer to the question",
  "citation": ["Quoted text from the contract"],
  "reasoning": "Why this is the answer"
}
```

## Files

- `index.html`: page layout
- `styles.css`: styling
- `app.js`: upload, preview and chat logic
- `config.example.js`: template for your private `config.js`
