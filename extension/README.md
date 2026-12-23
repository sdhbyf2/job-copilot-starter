# Local JobAgent — Chrome Extension (Manifest V3)

Clip any job posting from **Indeed, Reed, LinkedIn, NHS Jobs, Gumtree, Totaljobs, Greenhouse, Ashby, Lever, or local ads** directly into your local JobAgent dashboard in one click.

## Privacy
- Zero tracking, zero external servers, zero background scripts.
- Uses only `activeTab` + `scripting` when you click the icon.
- Sends data strictly to `http://127.0.0.1:4456/api/add-job` on your own machine.

## Install (Developer Mode — 30 Seconds)
1. Open Chrome and visit `chrome://extensions/`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension/` folder.
4. *(Tip)* Highlight the job description before clicking the icon — it auto-fills the description and detects any `mailto:` contact email on the page.
