# Contract Review

A simple web page for asking questions about a PDF contract. Upload a contract, see it on the left, and chat with an AI reviewer on the right.

## Key features

- **Upload a PDF contract** by dragging it in or browsing your files (PDF only).
- **Live preview** of the contract next to the chat, with a "Replace file" button.
- **Ask questions in plain language**; the contract and your question are sent to a webhook (e.g. an n8n workflow) that does the analysis.
- **Answers with evidence**: each reply shows the answer, the quoted **citations** from the contract, and the **reasoning** behind it.
- **Clear error messages** if the file isn't a PDF or the server can't be reached.
- **Private by design**: the webhook address lives in `config.js`, which is kept out of GitHub.

## Run it locally

No install or build step is needed. It is plain HTML, CSS and JavaScript.

1. **Download the project**

   ```bash
   git clone https://github.com/lukuluku/contract-review-app.git
   cd contract-review-app
   ```

2. **Add your webhook address.** Copy the example file, then open `config.js` and replace the placeholder with your own webhook URL:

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

The page sends a `POST` request (form data) with:

| Field   | Content                    |
| ------- | -------------------------- |
| `data0` | the PDF file               |
| `message` | the user's question      |

It expects JSON back:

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
