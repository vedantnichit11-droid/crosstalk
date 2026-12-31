# Help

First refresh the page and try again. Still stuck? Click Mr Octi and choose **Is ChatGPT working?** (or Gemini, or Claude). He tells you what is wrong.

## Finding chats

| Problem | Fix |
|---|---|
| Nothing happens | Refresh the page and ask again. |
| It found the wrong chat | Click **Not the right chat?** in the bubble and type words that are really in that chat, or part of the file's name. **Options → Show log** says what it searched for and what was in each chat. |
| Mr Octi misunderstood you | Use a short sentence with the app's name, such as `Mr Octi, send this chat to Claude`. He understands English best. |
| The AI says it can't see your other chats | Start your message with `Mr Octi`. |
| The AI looks in Google Drive instead | Start your message with `Mr Octi`, or wait a few seconds: if you named the other app, he offers to search it. |
| It searched the wrong Google account | Click **Search all my accounts** in the bubble, or click the extension's icon and pick another one. |
| It missed your earliest Gemini chat | Gemini only says when a chat was last used, and lists about 1,000 chats at most. Search for a word from that chat instead. |
| It finds nothing in Claude | If you have more than one Claude workspace, open the right one in Claude first. It searches the one you used last. |

## Files and long texts

| Problem | Fix |
|---|---|
| Pictures or files are missing | Tick them in the bubble before you send. Pictures that ChatGPT found on the web may have expired. Then open that chat and save them yourself. |
| The AI wrote code in the chat, not as a file | Ask for it by kind, such as `Mr Octi, get the CSS file from my Gemini chat`. The code becomes a file. |
| A long text is cut off | A message has room for about 16,000 characters, so only the parts that fit your question are sent. Say which part you need. If the bubble says **Too long for one message**, tick that chat to attach all of its text as a file. |
| The next AI does not have all of the unfinished work | Only what the first app saved can be taken along, so the last lines may be missing. At most 10 files fit into one message. The message names the others, so you can ask for them. |

## Sending to an open chat

| Problem | Fix |
|---|---|
| He does not list your chat | Only chats that are open in a tab of this browser are listed, up to six. Open it, then click **Look again**. |
| He takes the wrong part | He takes the last answer and the files. Say `send this whole chat to my current Claude chat` for the last messages, or write your own text after a colon. |

## Microsoft Copilot

Copilot is off at first. Click Mr Octi in ChatGPT, Gemini or Claude and choose **Use me in Copilot too**, then **Switch on Copilot**. Your browser asks you to allow copilot.com. The switch is also behind the extension's icon, which your browser may hide behind the puzzle piece.

| Problem | Fix |
|---|---|
| He is not on the Copilot page | Check that Copilot is switched on, then refresh the page. The address has to start with `copilot.com`. He is not in the Copilot app of Windows, the sidebar of Edge, Copilot for work (`m365.cloud.microsoft`) or GitHub Copilot. |
| You use Edge and he is not on the Copilot page | Some versions of Edge keep every extension off Copilot. Update Edge (**Settings → About Microsoft Edge**), or use Chrome or Brave. With a Copilot page open, click Crosstalk's icon: it tells you if your browser blocks him. |
| There is no Copilot switch, or it stays off | Your browser still runs an older version. Copy the new files into your old folder, then click **↻** on Crosstalk on the extensions page. |
| He can't find an old Copilot chat | He can't search Copilot yet. Open the chat yourself and tell him there: `Mr Octi, send this to Claude`. |
| Pictures or files from Copilot are missing | He takes the text and the code of a Copilot chat along. Save pictures and other files yourself. |

## Installing

| Problem | Fix |
|---|---|
| "Manifest file is missing" | You picked the outer folder. Pick the one inside it, which has `lib` and `sites` in it. |
| Google or Claude asks if you're human | Answer it there yourself, then stop searching for a few hours. If it keeps happening, stop searching that app. |

## Without his name

If you'd like an AI to ask Mr Octi by itself when you forget his name, set it up once: click the extension's icon, open **Extra: without his name** and choose **Set up**. It takes a minute for each app.

Then you can just write `what did I decide about the logo in ChatGPT?`. The AI answers with a code like `[[chatgpt: logo]]`, and Mr Octi does the rest.

Not solved? [Open an issue](https://github.com/vedantnichit11-droid/crosstalk/issues) and describe what happened. Leave out anything private.
