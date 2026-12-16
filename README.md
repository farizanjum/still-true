![Still True? TinyFish × Obsidian. Fact-check your notes on the live web.](docs/banner.png)

**[Download Still True? 1.5.3](https://github.com/farizanjum/still-true/releases/download/1.5.3/still-true-1.5.3.zip)** · [Watch the 77-second demo (MP4)](https://github.com/farizanjum/still-true/releases/download/1.5.2/still-true-demo.mp4) · [Try a sample note](examples/London%20workshop.md) · [Release notes](https://github.com/farizanjum/still-true/releases/tag/1.5.3)

Highlight a sentence or a whole note in Obsidian. TinyFish finds and reads live sources, even if you never saved a link. Check the quote, choose the corrections you trust and leave the rest of your writing alone.

## Why I picked Obsidian

I can open a project I haven't touched in a year and find the exact Python version I wrote down. What I usually can't find is the tab I had open when I wrote it.

I wanted to check that one number without leaving my notes. Obsidian already knows which words I selected. TinyFish can find the release notes and read the page. Putting them together means I can see the evidence next to my original sentence and decide whether to change it.

![Two proposed edits in Obsidian, with the Django release notes expanded and the UK travel fee shown separately](docs/review.png)

## Install on desktop

You need **Obsidian desktop 1.11.4 or newer**, internet access and a TinyFish account. The **72 MB install ZIP** includes the model, tokenizer and runtime (about 108 MB installed). There’s no second download on first use. You can skip Node.js, Python and the terminal.

1. Download **[still-true-1.5.3.zip](https://github.com/farizanjum/still-true/releases/download/1.5.3/still-true-1.5.3.zip)** and unzip it. GitHub's automatic “Source code” archives are for developers and lack the bundled model and runtime.
2. Open your vault folder in File Explorer or Finder. Open `.obsidian`, then `plugins`. Create `plugins` if missing. To see hidden folders, use **View → Show → Hidden items** on Windows or **Cmd + Shift + .** in Finder.
3. Copy the entire unzipped `still-true` folder into `plugins`. Check the folder layout below.
4. Restart Obsidian. In **Settings → Community plugins**, turn on community plugins if prompted, then enable **Still True?** under installed plugins. Only enable plugins you trust.

```text
Your vault/
└── .obsidian/
    └── plugins/
        └── still-true/
            ├── main.js
            ├── manifest.json
            ├── styles.css
            ├── NOTICE.txt
            ├── runtime.wasm
            └── model/
                ├── model_quantized.onnx
                └── tokenizer.json
```

## Connect TinyFish

Go to **Settings → Still True?** or start a check to see the connection prompt. Pick one method.

- **Browser sign-in**. Click **Connect TinyFish**, approve access in your browser and return to Obsidian. If nothing opens, use **Open sign-in link** or **Copy link** in the prompt. Keep Obsidian open and use the same computer. The private link expires after three minutes.
- **API key**. Open [TinyFish API Keys](https://agent.tinyfish.ai/api-keys) and create a key. In Obsidian, expand **Use an API key instead**, paste it into **TinyFish API key** and click **Save key**. The first check confirms access.

<img src="docs/connect.png" alt="First check with Connect TinyFish and the API key option" width="730">

Credentials entered in the plugin are stored in Obsidian's secret storage. Use **Disconnect** or **Forget key** to switch methods. This removes local access. Revoke a key in TinyFish if it was exposed.

## Run your first check

1. Open a new note in editing view and paste this deliberately outdated sentence.

   ```text
   Django 6.0 supports Python 3.11.
   ```

2. Select it and click the fish, right-click **Fact check**, or use **Ctrl + Alt + F** on Windows/Linux or **Cmd + Option + F** on Mac. You can also search the command palette for **Still True?**. Without a selection the command checks the current line.
3. Review the search terms, remove private details and choose **Check automatically**. With a single public HTTPS link, use **Check source** instead.
4. Compare the quote with [Django's release notes](https://docs.djangoproject.com/en/6.0/releases/6.0/#python-compatibility). In the demo, the plugin suggested changing just `3.11` to `3.12`. Use **Apply change**, **Keep original**, or **Save evidence** to add the quote and source below the original. Undo works in the editor.

### Check a whole note

Try the [London workshop note](examples/London%20workshop.md) from the video. It mixes two old facts with reminders and a packing list.

- Select the note body and run **Fact check**. The plugin picks likely claims on your device. Use **Show skipped** to check anything it missed. Untick anything private.
- Choose **Check 2 facts**. TinyFish searches for each claim and reads up to three pages per claim. **Stop and review** shows completed checks.
- Expand **Evidence** and open the source links. Eligible corrections start selected. Untick any you disagree with and click **Apply changes** once. **Keep original** leaves the note alone. If the note changed while you waited, run the check again.

More examples include a [500-word mixed note](examples/Friday%20demo%20night.md), a [developer handoff](examples/Project%20setup.md) and a [travel budget](examples/London%20in%20spring.md). They contain deliberate errors. Live results can change.

### Try a GitHub project

Paste these deliberately incorrect lines into Obsidian. Select all four and run **Fact check**.

```text
farizanjum/still-true is written primarily in Python.
The default branch of farizanjum/still-true is master.
farizanjum/still-true requires Obsidian 1.0.0 or newer.
farizanjum/still-true is a private repository.
```

TinyFetch reads the [public GitHub metadata](https://api.github.com/repos/farizanjum/still-true) and [Obsidian manifest](manifest.json). The plugin compares individual fields. It can also check star counts and the manifest version. Use the exact public `owner/repository` name. It doesn't inspect a private repo or infer how arbitrary code behaves.

### Review a long article

Start with **Show skipped** to see why a sentence was left out. The plugin keeps blockquotes and likely credential details out of automatic checks. Treat unverified timelines and quotes as manual checks. A current team listing and an older article can describe different people. When the sources connect a launch to a former executive, you can inspect both before accepting a name and tense change.

With **Auto** and a Groq key, **Refine with Groq** sends up to 24 selected borderline sentences for a second pass before searching. It can untick rows. Review the checkboxes before starting TinyFish. A failed refinement leaves your choices in place.

## What runs on my computer?

Still True? picks likely facts in the editor. TinyFish then searches the web and reads the pages you need. Back on your computer, rules handle some dates, names and platform lists. For other claims, a small English model called [DeBERTa v3 xsmall](https://huggingface.co/cross-encoder/nli-deberta-v3-xsmall) compares your sentence with excerpts from those pages.

The model scores whether an excerpt supports the sentence, contradicts it or gives too little information. It runs in a background worker with ONNX Runtime Web. The plugin checks the model files against their expected SHA-256 hashes before loading them. If a file is missing or damaged, reinstall the complete ZIP.

## Privacy, limits and optional Groq

- **TinyFish** receives search terms, which can include most of a claim, and public URLs. The plugin doesn't index your vault. Quick check skips the search preview for eligible claims during the current session. Never select secrets, signed URLs or private material. Usage limits and charges can apply, including for requests already started when you stop.
- **Local** uses TinyFish for web access and compares the evidence on your computer with a bundled English classifier and rules. It needs no Groq key.
- **Auto** is available with a Groq key. Add one under **Settings → Still True? → Optional Groq assistance**, or set `GROQ_API_KEY` before launching Obsidian. Auto can send unresolved claims and source excerpts to Groq's `openai/gpt-oss-120b` after retrieval. Select Local to skip Groq. With a key present, Auto is the default again after reload.
- **TinyAgent** is an optional, potentially paid single-source check that requires a TinyFish API key. It sends the claim and URL to a browser agent.

The plugin works best on plain English. It previews up to 60 candidate claims of up to 500 characters each. Formatting, tables, long sentences and code can be skipped. **Needs review** means the evidence was weak, missing or conflicting. Confirm important claims against the original page. Questions and uncertain results never trigger automatic edits.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Plugin missing or model unavailable | Check for a nested `still-true/still-true` folder. Reinstall the complete release ZIP and restart Obsidian. |
| Browser sign-in times out | Try a fresh link on the same machine. If local callbacks are blocked, use an API key. |
| Key rejected | Check your TinyFish account limits or use **Forget key** and save a new one. |
| Shortcut conflicts | Run **Fact check** from the command palette or change it in **Settings → Hotkeys**. |
| No suggested edit | Try a single complete sentence in editing view. **Review sources** lets you check another page. The plugin only changes a value it can isolate safely. |

To update, disable Still True?, back up its plugin folder, replace that folder with the full new release and restart Obsidian.

## Build from source

Use Node.js 22 and npm. The first build needs internet access to download the pinned model and notices. Tests use fixtures and need no account or API keys.

```sh
git clone https://github.com/farizanjum/still-true.git
cd still-true
npm ci --ignore-scripts
npm test
npm run build
npm run verify
```

Install the ZIP in `dist/` using the steps above. The verification step checks the file list and model digests and writes a SHA-256 checksum. See [the developer guide](DEVELOPMENT.md) for the request flow, model and safety checks.

Built by [Fariz Anjum](https://github.com/farizanjum). This independent plugin connects [Obsidian](https://obsidian.md/) and [TinyFish](https://www.tinyfish.ai/). Their names and marks belong to their respective owners.
