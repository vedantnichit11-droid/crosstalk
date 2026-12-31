<p align="center"><img src="icons/icon-512.png" width="112" alt=""></p>

<h1 align="center">Crosstalk</h1>

<p align="center"><b>ChatGPT, Gemini and Claude, working together.</b><br>Find a chat from one AI in another, bring its files along, and hand work from one to the next.</p>

<p align="center">
<a href="https://github.com/vedantnichit11-droid/crosstalk/releases/latest"><img src="https://img.shields.io/github/v/release/vedantnichit11-droid/crosstalk?label=download&color=7a4fd0" alt="Latest release"></a>
<img src="https://img.shields.io/badge/browser-Chrome%20or%20Brave-a77bf3" alt="Chrome or Brave">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ffc247" alt="MIT license"></a>
</p>

<p align="center"><img src="docs/crosstalk.png" alt="A ChatGPT page with the message “Mr Octi, get my budget app chat from Gemini”. A speech bubble says that the chat was found and offers to send it to ChatGPT."></p>

<p align="center"><sub>The real extension on an example page.</sub></p>

Crosstalk is a free browser extension. Start a message with **Mr Octi**, the little octopus in the corner, and he does it before the AI even sees it. There is no server, no API key and no tracking.

## Features

- **Search across apps.** Find a chat by its topic, by date, or just "my latest Gemini chat".
- **Files too.** Bring along pictures, PDFs, ZIPs and code that was written in a chat.
- **Teamwork.** Say who does what, and each AI passes its work on to the next.
- **Copilot too, if you want.** Click Mr Octi and choose **Use me in Copilot too**. Mr Octi can hand work to it and from it, but he can't search old Copilot chats yet.
- **Limit used up?** Another AI finishes the work, with your request and files filled in.
- **You stay in control.** You see what will be sent, and nothing goes out until you say so.
- **Plain English.** A tiny language model (0.3 MB) inside the extension reads your message, typos included.

<p align="center"><img src="docs/features.png" alt="Three speech bubbles: choosing pictures from another chat, handing the CSS over to Claude, and choosing which AI goes on after a limit is used up"></p>

## Install

**[Download crosstalk.zip](https://github.com/vedantnichit11-droid/crosstalk/releases/latest/download/crosstalk.zip)**, then:

1. Unzip it and put the folder somewhere safe, like Documents. The extension stops working if you delete it.
2. Open `chrome://extensions` (or `brave://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder that has `lib` and `sites` inside.

ChatGPT opens, and Mr Octi shows you around in four short steps. Just be logged in to the apps you want to use. Two of the three are enough.

**Copilot is off at first.** To add it, click Mr Octi in ChatGPT, Gemini or Claude, choose **Use me in Copilot too**, then **Switch on Copilot**, and allow copilot.com.

> [!IMPORTANT]
> Crosstalk is unofficial and uses your own logins. Tools like this may be against the rules of these apps (Anthropic's terms, for example, don't allow scripts without permission), and your account could be limited. Use it at your own risk.

## Use

| Write | What happens |
|---|---|
| `Mr Octi, get my logo from Gemini` | He finds it and attaches it |
| `Mr Octi, what did I do in ChatGPT yesterday?` | He finds yesterday's chats |
| `Mr Octi, send this chat to Claude` | Claude opens with your last messages and files |
| `Mr Octi, send this to my current Claude chat` | He shows your open Claude chats, and it goes into the one you pick |
| `Mr Octi, tell my working chat to use blue` | He writes “use blue” in the open chat you pick |
| `Mr Octi, make a prompt about a bakery site and start working on it in a new chat` | The prompt is written here, and a new chat carries it out. Name an app or say “new window” if you like |
| `Mr Octi, make a bakery website. You do the HTML, Claude the CSS.` | Each AI does its part, one after the other |
| `Mr Octi, if you hit the limit, go on with Gemini` | He offers Gemini when your messages are used up |

Click him for ideas, for the guide (**Show me how**) or to check that everything works. Keeping one tab of each app open makes it faster.

Something not working? See [Help](docs/HELP.md).

## Privacy

- Crosstalk has no server. It uses the same requests as the websites, with your own login. Login tokens are never saved.
- What you send to another AI goes to the company behind it: OpenAI, Google, Anthropic or Microsoft.
- Your chats aren't saved. A log of your last 100 questions, with the names of the chats and files it found, stays in your browser. You can read it, empty it or turn it off under **Options → Show log**.
- Your settings, the names and emails of your Google accounts, and when a used up limit is over also stay in your browser.

## Update

Download the ZIP again and copy the new files into your **old folder**, over the old ones. From another folder, your settings start from zero. Then click **↻** on the extensions page and refresh your AI tabs.

## Development

Plain JavaScript with no dependencies and no build step. `npm test` runs the tests, with Node.js 22.2 or newer and Chrome or Brave.

| Folder or file | Contents |
|---|---|
| `sites/` | Everything that runs on the websites. Look here first if one of them changes. |
| `lib/` | Searching, choosing the right chats and files, handing work over, and the language model |
| `background.js` | Runs the searches |
| `tests/` | Tests with made-up chats and pages |

Please don't raise the request limits or add ways around the websites' checks.

## Credits

- [gemini-exporter](https://github.com/OTLFrostA/gemini-exporter), [ai-chat-exporter](https://github.com/nikolaylosev/ai-chat-exporter), [parlai](https://github.com/kendreaditya/parlai) and [claude-graft](https://github.com/aaditya-v-more/claude-graft), for working out how the websites load chats.
- Anton and Space Mono, under the SIL Open Font License. The license texts are in [`fonts`](fonts).

ChatGPT, Gemini, Claude and Copilot are trademarks of their owners, who have no connection to this project.

[MIT license](LICENSE) © 2026 vedantnichit11-droid
