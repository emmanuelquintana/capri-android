# Changelog (English)

The same as CHANGELOG.md (Spanish, the original), in English: the app shows it when it's in English.

## 1.13.0

- **Chromebook:** Capri adapts to Chromebook windows and keyboard.
- **Kick and TikTok in live mode, no key:** paste your Kick channel link or your TikTok @username and Capri reads your live chat, just like with Twitch. If TikTok doesn't answer, she goes back to reading the comments on your screen.
- **Reorganized menus and search:** at the top of the app there is a search bar that finds anything (settings, functions, commands, outfits…) and takes you straight there, with the card open. The cards in Functions and in the long screens of Settings now start folded, showing their name and one line, so you can see everything at a glance. Commands left the bottom menu (there is a prominent button in What’s new), the player sits right before Settings, and Settings is always last. The community store comes first in Customize and also in What’s new, and the what’s-new tour now shows the security scanner and the store.
- **Security scanner (Functions):** checks your apps and any file you choose without asking for any dangerous permission (so banks keep trusting Capri). It reads each app's warning signs (not from a store, accessibility service, device administrator, reads texts…) and, if you paste your own free VirusTotal key, asks whether known scanners flag the app or file: only its fingerprint (SHA-256) is sent, never the file. It never deletes or blocks anything; you decide in Android's Settings. It's not a full antivirus.
- Fix: picking a file for the chat and uploading a skin used the same internal code and could be mixed up.
- **Understands what you say much better:** what her passive ears (a small offline model) hear is transcribed again by the phone's own, far more accurate speech recognizer, with the language fixed and your commands as hints; the mic raises quiet voices on its own. If your phone can't do it, it works as before.
- **Sharper hearing, with your key (optional):** in Voice settings you can turn on that what you ask right after her name is written by a Whisper model in the cloud, with your own Groq (free) or OpenAI key. Only the sound of that request leaves the phone, never her passive listening, and it works on any Android. If it fails, everything goes on as before.
- **Badly heard commands, forgiven:** if the recognizer writes "maja el volumen" or "alo whatsapp", Capri brings it to the command it most resembles (time, date, music, volume, flashlight, weather, opening apps) when the text as written isn't understood, without touching what is meant for her AI.
- **Wardrobe renewed:** four new Christmas outfits (Christmas sweater, Reindeer, Santa and Nutcracker) and filters by category (Everyday, Anime, Fantasy, Gamer, Cyberpunk, Christmas). New ones carry a “New” tag, and the Personalizar card counts and shows her outfits and accessories by itself, so whatever is added to the wardrobe shows up there.
- **Christmas accessories for any outfit:** reindeer antlers with lights, nutcracker hat, snow crown, pom-pom beanie, Christmas lights, candy cane and a gift.
- **New moving effects:** snow, Christmas lights, stars, hearts, petals, code rain and glitch. Auras now show in full in their thumbnail (they were cut off) and each has a name.
- **Outfits that looked wrong:** the Demon Hunter (and others) no longer end up with the skirt cut in a rectangle or a loose piece beside her; the thumbnails are sharp.
- **Submitting your skin is a web form:** the button in the store and in “Create your own Capri” opens the page to send your design with your credits; Emma only approves it.
- **Your account saves more:** the community skins you added come back by themselves on a new phone, along with your wardrobe and effects.
- **✨ What's new**
- The new settings now travel with your account: Christmas mode, pronouns and personality, daily news, music app and player, cloud voice (service, model and voice, never your keys) and the Now Bar. What depends on each phone (chosen apps, Home Assistant, keys, performance) stays on it.
- Her voice speaks faster: the connection to Fish Audio and ElevenLabs opens while her AI is writing, and the next sentence is requested while the current one plays, with no pauses in between.
- Choose which apps Capri may announce and turn on Do not disturb when you want quiet.
- Import downloaded music to request songs by title and artist; when a song is not in your library, Capri tries your chosen service.
- Capri can choose a local model based on available memory and storage.
- Connect a YouTube live stream with your key to read its chat; Twitch is read by just pasting its link, no key; TikTok still uses the screen.
- Try continuous conversation on Android; interruption depends on the device’s echo cancellation.
- Turn animations off to keep Capri still while her dialogue and controls remain available.
- **Community skin store:** in her Wardrobe, a new button opens skins made by the community. Each one shows who designed it and whether it was made with AI or drawn by hand, and you can give it your heart. Sort them by most loved or newest. Only a light preview is shown: the full skin is downloaded when you add it, and then it stays in her outfits to put on whenever you like.
- Stronger verification for updates and voice models. Pair your Termux hooks again once. Statistics are opt-in and Ollama on another device uses HTTPS.
- **Music, ears and settings.** Add local audio or link Spotify Connect. Search TIDAL and Deezer. Capri waits longer through pauses, and you can search Settings.
- **Spotify now connects for real:** the redirect address is now `capri://spotify-callback` (Spotify rejected the old one as "not secure") and it returns to Capri by itself. The connection guide was redesigned and the tab bar no longer covers it.
- **Revamped player:** the Music tab is now just the player (with Capri's face), loads your Spotify playlists and liked songs, and controls respond instantly. Keys, connection and the guide live in Settings › Player.
- **Spotify-style music, with Capri:** your playlists are big cover cards, opening one shows its songs and tapping a song opens the big player with her beside it. “Change the music to…” (and “I want to hear…”) now works by voice and chat, and Spotify always plays on this device, not another one on your account.
- **Twitch in live mode:** paste your Twitch channel link (no key) and Capri reads your live chat. YouTube Live works too, with your key.
- **Capri, your assistant:** “turn off the lights”, “turn on the living room fan”, “set the AC to 22 degrees”, “open the blinds”. Connect your Home Assistant in Settings › Smart home (Alexa, Google Home, Hue, IKEA, Tuya and more connect to Home Assistant; there is no other open route). Your token stays sealed on your phone.
- **Voice calls:** “call Mom”, “give Ana a call”, “call 555…”. It looks the name up in your contacts (if you allow it in You › Your contacts), forgives recognizer mistakes and opens the phone with the number ready; you press call.
- **Alarms and timers by voice:** “set an alarm for 7”, “wake me up at 6:30”, “timer for 5 minutes”. They’re set in your phone’s clock app, in all 9 languages; typing it in the chat works too.
- **Daily headlines on her own:** now and then, instead of a random remark, Capri tells you a headline of the day out loud (Google News in your language, no account). Turn it off in Settings › Daily headlines.
- **Understands your commands much better:** if the recognizer writes “produce sweet solitude” or adds a stray word first, Capri still hears the verb you meant. It tries every version the recognizer heard and keeps the one that is a command; commands are handled on the phone, without the AI. The first time you turn on Christmas mode she says “Merry Christmas, choom!”.
- **More ways to ask for everything:** pause, next, volume, news and play are now also understood in German, Italian, Japanese and Vietnamese, and with “I want to hear…”. “How’s the climate?” means the weather, and “turn on the phone’s lamp” means the flashlight. Capri hands the recognizer the words of its commands so it gets them right more often (fixed words only, nothing of yours).
- **The weather, said out loud:** “what’s the weather like?”, “will it rain tomorrow?” (Open-Meteo, no account); tell her “my city is…”.
- **Understands you better:** it ignores “please”, “can you…?”, “hey” and fixes names the recognizer misspells (spoti fai, wasap, you tube…). Noises that aren’t a voice no longer trigger anything.
- **Twitch with no outside service:** Capri connects to your channel’s chat anonymously and read-only.
- **Music:** the now-playing bar can be made compact and dragged around (it's remembered). New music app option: YouTube Music, which opens the song already playing.
- **Music is now a tab** of the app, like Chat or Games, in Capri's own style: plates with a cut corner, yellow buttons, what's playing in a cyan frame and the current song lit in green. Creating or deleting a playlist no longer opens a system box.
- **How she treats you:** in You › How she treats you, pick your pronouns (she, he, they, name only, or don't assume) and her personality: tender, sarcastic, shy or energetic. She also knows a little Cyberpunk: Edgerunners, but only brings it up if you do.
- **Claude (Anthropic)** is now an AI you can connect with your key.
- **Double tap to pet her** and **Pause** in her quick menu: she leaves for 5, 15, 30 min or 1 h and comes back on her own.
- **Look at my screen** under the chat's text field, and the wait before the picture goes up to 10 s. What she says about your screen stays in the chat so you can answer her.
- **Your apps:** pick the music app and the video app instead of the defaults. "Set an alarm for 7" makes the reminder. If you go days without talking to her, she's a little jealous when you're back (off in You › How she treats you).
- Set how often she checks the screen and stream; free AI uses a minimum of 45 seconds.
- Say "listen to this video" and Capri hears what is playing on your phone (YouTube, TikTok…) and tells you what it says. It needs Android 10 or newer, the microphone permission, screen capture and a Gemini key; some apps block recording their sound.
- Say "Capri, sing" and she sings you a little song of hers to cheer you up.
- **ElevenLabs:** in Settings › Her cloud voice you pick Fish Audio or ElevenLabs; paste your key and the ID of a voice from your account and she speaks with it in real time. The key stays on your phone.
- **Cast to another screen:** connect a TV or monitor and her face fills the screen, moves while she talks and shows what she says (Settings › Cast to another screen).
- **Read notifications aloud:** in Settings you can have Capri tell you who each notice is from, or read the message too. Off until you turn it on, with your app filters and Do not disturb.
- **More solid continuous conversation:** it uses the phone’s “call” input with echo and noise cancellation, and ends by itself after 3 minutes of silence.
- “Put it on vibrate” and “normal sound”: Capri changes the phone’s ringer by voice.
- **Community store:** now with a search box by name or author.
- **Christmas mode (optional):** falling snow, string lights and her Christmas phrases. After updating she asks if you want it; change it in Settings › Her.
- **200 new phrases in her voice** (55 Christmas ones, played only with the mode on), in Spanish and English. Capri downloads them by herself when you open the app.
- **3 new mini-games:** Catch the gifts, Merge and Dice race.
- **4 Christmas outfits** in her wardrobe: sweater with hat, reindeer, Santa and nutcracker.
- **Short circuit:** say “Capri, short circuit” and the screen shakes while she hops through four of your apps (never banks or wallets) and leaves you on the home screen.
- **Install and understand files:** share (or pick with the chat’s 📎) an APK and Capri tells you what app it is, whether it’s new or old and whether any permission looks odd; Android’s installer opens for you to confirm, she never installs on her own. With any other file (a zip, an installer…) she tells you what it looks like and whether it’s safe.
- **Pick your microphone:** in Settings › Voice › Ears you choose whether her ears use the automatic microphone, the phone’s or the headset’s (wired, USB or Bluetooth).
- **Check my apps:** say “Capri, check my apps” and she tells you which ones ask for the most delicate permissions (and which didn’t come from a store) so you can take a second look. She’s not an antivirus and deletes nothing: you decide in Android’s Settings.
- **Photo in the chat:** a 📷 button in the Chat tab takes a picture right now and sends it to Capri: she tells you what it is, translates what it says or helps with what you show her.
- **Circle to search (like Google Lens):** say “Capri, circle to search” or tap ◯ under the chat: your screen freezes, you circle something with your finger and Capri tells you what it is (or translates what it says) or sends it to Google Lens.
- **Capri sitting in the chat:** she sits on the bar where you write, in the Chat tab.
- **Talk live with one tap:** the 🎙 button in Chat lets you talk with Capri like on a call: she listens without her name, answers out loud in short sentences, and you can interrupt her.
- **Her voice where you want it:** in Settings › Voice you choose whether her voice comes out automatically, from the phone’s speaker or from your headphones.
- **Ultra light on its own:** on very modest phones, “Automatic” picks Ultra light by itself the first time (change it in Settings › Performance).
- **Up-to-date commands:** the list of what you can ask her now has the new ones (circle to search, listen to this video, weather, news, alarms, home, short circuit…).
- **1.13 tour:** after updating, it shows you where the new things are.
- **How often she looks at your screen, your way:** now you can pick 10 s, 20 s, 30 s, 45 s, 1, 2, 3, 5, 10, 15 or 30 min or 1 h (with the free AI, 45 s minimum).

- **🎙️ GPT Live (real-time voice, with your key)**: in Settings > Voice > “GPT Live” add your OpenAI key and talk to Capri out loud in real time, cutting in whenever you like (or say “Capri, talk live”). It only starts when you ask; the key is stored sealed on your phone. ElevenLabs and Fish Audio are now named in “Voice in the cloud”.
- **🗣️ Your voice on all your phones (optional):** in Settings > Ears you can turn on “Remember my voice on my other phones”: your voiceprint (numbers only, never recordings) travels with your account and another phone knows you at once. It comes off. And “Capri, help me play” now asks her for tips about what she sees on your screen (she advises, she never taps for you).
- **🛠️ Bugs fixed**
- You can tap "Accept" on the screen capture permission again: Capri steps aside while it shows.
- The icon of an uninstalled app no longer stays floating on screen.
- "Report a bug" no longer says "not possible right now" when the counter fails.
- The app closes on its own less: if Android refuses its start, it tries another way and leaves the reason in the log.
- Capri attempts to use a connected headset microphone and refreshes listening when input devices change.
- Local voice rejects invalid samples and severely clipped audio before playback.
- Fish checks each sentence before playback and rejects corrupt or severely clipped audio.

## 1.12.4

- **🛠️ Bugs fixed**
- **Installs on more phones:** fixed the “App not installed as package appears to be invalid” message. Capri’s file is now about 55 MB instead of 87, so it downloads faster and is less likely to arrive cut short.
- **Updating from the app:** if the internet drops halfway, the download picks up where it left off, and Capri checks the file is complete before opening the installer. It no longer downloads twice at once.

## 1.12.3

- **✨ What's new**
- **“Paste” button:** wherever you enter a key (your AI, Fish Audio) or a voice ID there is now a “Paste” button beside it that puts in what you copied with one tap.

## 1.12.2

- **🛠️ Bugs fixed**
- **Language:** connecting your AI or bringing back your account copy no longer switches the app and Capri to another language on their own.
- **Your settings:** a copy from your PC or another phone no longer changes this one's size, voice or modes, and what you save while she starts is no longer lost.
- **DeX mode:** on the monitor, Capri, her cards and her chat now show at a normal size (they used to be huge).

## 1.12.1

- **🛠️ Bugs fixed**
- **Download her voice:** her phrases and profile download again (it used to say «No se pudo: size»).
- **Cut-off phrases:** her recorded phrases no longer lose their start, and the ones that sounded wrong were recorded again.
- **Voice tutorial:** the card no longer runs off the screen or covers what it shows you, and Back closes it.

## 1.12.0

- **✨ What's new**
- **Her cloud voice (Fish Audio):** with your Fish Audio key (the free model is enough) she speaks in her real voice in Spanish, English, Portuguese and Japanese.
- **See which voice is talking:** under each answer, a color tells you: blue is the cloud, green her voice on the phone, yellow her recorded phrases and gray your phone's voice.
- **She talks sooner:** she starts speaking while she's still writing the answer.
- **"Hey Capri" with no beeps:** she listens for her name inside the phone, sending nothing to the internet, and can learn to listen only to you.
- **Your account:** sign in with Google or your email, and your chat, her memory and your settings save themselves and move to your other phone.
- **Your profile:** your photo or icon and your name, also next to your messages.
- **More useful:** send her PDFs, Word files or audio, ask her what song is playing, have her answer your messages, get today's news or search your chat.
- **Pick your AI and its model:** save several keys and pick the model for each. If one AI is full, she moves to another on her own.
- **Features tab:** sleep mode, your classes and what looks after you, in one place. Settings are tidier now.
- **Make your own Capri:** download her design, draw her an outfit and send it from Customize.
- **4 new languages:** Vietnamese, Japanese, German and Italian.
- **And more:** two widgets, three mini-games, shake her and she gets dizzy, a new face when she looks at her phone, and Emma on TikTok and X.
- **🛠️ Bugs fixed**
- **Microphone:** "Hey Capri" now really hears your question after her name, and leaves the microphone free during calls and voice notes.
- **Her voice:** she no longer goes quiet mid-answer, her recorded phrases play again and she's heard in your screen recordings.
- **If her cloud voice fails,** she tells you why and carries on with another voice.
- **Lighter:** less battery and less heat on simple or older phones.
- **32-bit phones:** it installs again.
- **Outfits and screens:** no double arms or mixed-up clothes, and full screens fit properly.

## 1.11.7

- Her voice engine no longer throws the answer away.
- Now she really talks.
- Her phrases on vibrate too.

## 1.11.6

- Downloading the most faithful voice no longer fails with “busy”.

## 1.11.5

- Her voice for answers, now from Android 10.

## 1.11.4

- The pill menu no longer covers where you write to her.

## 1.11.3

- See how far each download is.
- «How do I give her her voice?» tutorial.
- «Hear her voice» always answers.
- The A/B comparison of her voice is gone.

## 1.11.2

- «Download her voice» works now.

## 1.11.1

- Her faithful voice can now be downloaded on 6 and 8 GB phones.
- **Reminder:** her voice engine (experimental) needs Android 12 or newer.

## 1.11.0

- Chat is the heart of the app.
- Games get their own tab.
- **3 new games:** Connect 4, Memory (with her faces) and Neural sequence.
- Floating Capri steps aside while you play.
- Her old animations are back.
- **8 new outfits:** Maid, Neon maid, Astronaut, Idol, Gamer hoodie, Punk rocker, Charra and Winter, in her Wardrobe.
- **Sleep mode:** Capri sleeps with you.
- **Reaction mode:** tell her “Capri, watch videos with me” and, while you watch a video, she watches with you, gives her opinion now and then and notes it in her chat to remember it.
- **Braindances:** give her lots of love (pet her, talk to her) and every so often she records you a braindance: a memory of hers, scene by scene, to watch in the app (Settings › Personal settings › Braindances).
- She talks in the singular.
- DONATE button.
- Her pill in the status bar (Android 16+).
- Better on Huawei and Honor.
- New Discord link.
- **New menus:** the pill menu now has Chat, What’s new, Community, Games, Customize, Commands and Settings.
- Guided tour of what’s new.
- **Capri Voice (her voice):** Capri now speaks in her own voice, in Latin American Spanish and English.
- Get it when you update.
- All her answers in her voice (optional, experimental).
- Her voice modes (Automatic, Light, Balanced, Max fidelity, Custom), an A/B comparer and advanced options (import, check, remove) in Settings › Voice settings.

## 1.10.1

- The second Capri no longer spins.
- Microphone on Huawei (and others).
- Spotify plays the song.
- Installs on Huawei and Honor.
- **Support Capri (optional):** once in a while, never in the first days, a note shows up to support her on PayPal.
- **Cleaner animations:** in several of them (dancing, guitar, laughing, stretching, listening, some game ones…) Capri slid sideways from one frame to the next.

## 1.10.0

- **Her new look:** all her animations, poses and faces are redrawn with her real mask (the green plate with her big eyes), plus two new ones: lying on your keyboard and on her phone while you play.
- No more missing arm.
- The chat no longer moves while you type.
- **Banks:** many banking apps won't work with another app on top.
- Your songs on Spotify (optional).
- No more blank answers.
- She talks in the singular.
- **Microphone:** on phones that listen a few seconds at a time, it turns on and off less in silence.
- Looking at your screen with Groq.
- Goodbye white screen while dancing.
- **Play with her:** chess, minesweeper, 21, tic-tac-toe, ping pong and rock-paper-scissors, no internet needed.
- Her memory no longer vanishes.
- **Out of nowhere:** her Quick Settings tile or her notification button makes her appear with a glitch and a hello, even while you watch videos or play.
- **Cyberpunk games:** the games screen is now Night City neon, with Capri watching you from the corner, her mask as her piece in tic-tac-toe, on her cards and on her ping pong paddle, and a stamp at the end of each game.
- Capri plays like a real rival.
- **Two Capris:** spread two fingers on her (or tell her "Capri, split") and there are two.
- She uses your phone for you (optional).
- **Chat history:** in «You», everything you told her and what she answered, by day, with search.
- Your question isn't cancelled anymore.
- **Messages by WhatsApp:** "Capri, tell Ana on WhatsApp I'm on my way".
- **Her beam:** when you uninstall an app, Capri shoots it and it disintegrates.
- She dresses herself (optional).
- **Battery saver (optional):** in «You», pick 15, 20 or 30%.
- Icon mode with more faces.
- She remembers you better.
- **While you type:** she lies on top of the keyboard; in games, she's on her phone.
- Her voice can be turned off.
- **Microphone:** fixed "error 12" on some Samsung phones with Android 16.
- Looking at your screen.
- **Groq:** no longer picks a voice model by mistake that asked to accept terms.
- Notifications and music bar.

## 1.9.1

- Fewer closes and white screens.
- **OpenRouter:** looking at photos and videos no longer fails with "something went wrong".
- Gamer mode with cloud games.
- She peeks into your notifications.
- **Microphone:** no more repeated "The speech recognizer failed (error 5)", she remembers how your phone listens, and no more beep each time the mic turns on and off (media sound is muted only for an instant; never your calls, alarms or notifications).
- **With a mouse:** if you use your phone with a mouse, you can now click Capri.

## 1.9.0

- **Report a bug:** in Settings, tell us what happened and it goes straight to Emma on Discord, with the version and Capri's internal error log (without your name, your messages or your keys).
- **Her menu sideways:** with the phone on its side (while gaming, say) it fits in two columns and has a bar that shows there's more below.
- **Wardrobe:** the Sandevistan aura no longer looks cut up (now it's three clean trails), the See-through options show you how she'll look, and on some phones her preview no longer shows up as a white box.
- Your classes and your calendar.
- Her icon in your notifications.
- Share things with her.
- She translates your screen.
- Tips for your games.
- **Streaming mode:** when you're live (TikTok, Twitch, YouTube, Kick…), she reads your viewers' comments on your screen and answers them out loud, as your co-host.
- **Her accent:** in Settings › Talk to her, pick how she sounds in your language: Mexico, Spain, Argentina, Colombia…; American or British; Brazil or Portugal; France or Québec.
- She reacts on her own to what you're doing.
- You can tell she's listening.
- **Discord at hand:** the Discord button is now right under the one that starts her.
- No more getting stuck on start.
- Fewer "servers are swamped".
- **Your birthday:** now and then she asks when it is (or tell her: "my birthday is May 3rd"), and on the day she celebrates you: confetti, she wishes you a happy birthday out loud and throws her party.
- **Cyberpsychosis effect:** in her Wardrobe › Effects, red copies of her twitching around her, like the chrome taking over.
- Her voice no longer wakes up when you move the phone.
- If her page freezes.
- **Faster answers:** she keeps the connection to her AI open between messages and gets it ready when you open her chat, so your message goes out without waiting to connect; and if a server gets stuck she tries another model sooner.
- Switching tabs no longer stutters.
- Light mode for older phones.
- **Fewer grey boxes:** her window uses much less graphics memory, which is what left parts of her grey and made her close and reopen by herself.
- The mic no longer turns on and off nonstop.
- **Finer "Strictest" filter:** she ignores far-away voices, like the TV or someone across the room.
- Settings sorted into three tabs.
- Your birthday in the app.
- **New animations:** she listens with a hand to her ear, waves in streaming mode, blows out her cake's candles and throws her party on your birthday.
- **Anonymous statistics:** once a day the app says "someone uses Capri" with a random number (not your phone's), the version, the language and the Android version, to know how many people use her.
- Ghost mode just for her.
- She peeks into your notifications (optional).
- **Capri widget:** put it on your home screen, in her colors and with her face (it changes when she's off or put away): start her, talk, have her look at your screen, dress her, and put her away or bring her out, in one tap.
- She hears you when you pause a video.

## 1.8.2

- Her animations with an outfit on, too.
- **Lighter:** she no longer loads all her animations and every outfit when she starts, only each one when it's used.

## 1.8.1

- The wardrobe, now also as a screen in the app.
- **Fixed:** in *Settings → Talk to her*, the noise filter, how-you-talk and voice buttons did nothing while Capri was on your screen.

## 1.8.0

- **Her wardrobe:** a new *Dress her* button in the quick menu (also in *Settings → Wardrobe* or by saying “Capri, get dressed”).
- **Cyberpunk: Edgerunners:** Capri is from the second season, so the wardrobe has a section for the series, with outfits inspired by both seasons (David, Lucy, Rebecca, Maine, Dorio, Kiwi, Pilar, Falco, Faraday, Adam Smasher, Gloria, Sasha, D., Talia Yang, Kingsley, Roman Carax, Avida and Kyoko), accessories from the series (David’s cross, Kiwi’s jaw mask, Lucy’s monowire, Roman’s backpack) and the **Sandevistan** effect: green, cyan and violet afterimages trailing behind her.
- A comfier gamer mode.
- **More alive:** new faces (angry, sad, in love, thoughtful, focused, bored, cringing, wink) that match what she says, new flashes when something gets to her, and new poses: when she’s bored she sprawls on her back, sits hugging her knees or leans on the edge of the screen; she sleeps curled up and waves when you call her.
- Animated frame by frame, like anime.
- She looks after you and your phone.
- She no longer talks about herself when she looks at your screen.
- Which AI can see your screen.
- “The AI is busy”, much less.
- Voice commands that actually do something.
- Her voice and her ears, your way.
- Grabbing her no longer fails.
- “Replay the welcome” no longer breaks anything.
- **Fixed:** the “messages… content must be a string” error when looking at your screen with a Groq model that can’t see images.
- And a secret.

## 1.7.1

- **Quick menu:** holding her now opens a short menu with what you use most: talk, look at your screen, teleport, satellite, put her away, a few moves (hop, spin, stretch…) and her modes as switches (live, ghost, icon, no gravity, gamer).
- **Clearer settings:** the full menu is sorted into sections (her AI, her, your phone, more) and the screen behind dims (and blurs on Android 12 or newer), so it reads over any app.
- AI model in two steps.
- Her panel no longer shows up without a background on older phones.
- With a Gemini key she answers much faster.

## 1.7.0

- **Icon mode:** only her green mask stays on screen, eyes open, and she keeps commenting from there (what she sees on your screen, cheers in gamer mode, her chat, a line now and then).
- **No gravity:** she stays right where you put her, even in the air.
- **She remembers you:** after a chat, Capri notes down what matters about you (what you like, the people you tell her about, what’s going on with you, how things went) and remembers it next time, so you pick up where you left off instead of starting from scratch.
- **NVIDIA AI:** you can now give her a free NVIDIA key (build.nvidia.com), with lots of models to pick from.
- **More languages:** in *Settings → Idioma · Language* pick Automatic, Español, English, Français, Português or Русский, for the app and for what she says.
- New Community tab.
- She comments on what you watch.
- She can see your screen with more AIs.
- She no longer vanishes when a notification arrives.
- The keyboard no longer closes on its own.
- She connects on older phones.
- Errors you can understand.
- **Voice chat:** if the AI takes a while to answer, she says out loud that she’s thinking, instead of going silent.

## 1.6.2

- **Join the community:** the community’s Discord and Emma’s TikTok, at the end of *Settings* and at the end of Capri’s menu.

## 1.6.1

- Automatic gamer mode now really notices when you leave the game.
- *Settings → Log* now notes which app she sees in front and when gamer mode turns on or off, in case some game isn’t detected properly.

## 1.6.0

- **Gamer mode (Capri’s own idea):** for when you play.
- Automatic gamer mode (optional).

## 1.5.1

- Your videos and music no longer pause.
- “Paste” button for your AI key.
- A key set from the app no longer keeps asking for another.
- Music bar your way.
- **Notices higher up:** your notification cards no longer show up mid-screen, but at the top, right where Capri can still climb on them.
- Capri no longer gets lost.
- **Cleaner notification:** it no longer repeats every notification or song you get (Android already shows them), it says “On your screen. Tap here for my menu.”, and the last thing she said goes away after 10 minutes.

## 1.5.0

- Capri no longer shoots off.
- **Pick her size:** in *Settings → Capri on your screen*, from mini to huge.
- **Ghost mode:** Capri stays on your screen but can’t be touched and doesn’t get in the way: your taps go through to the app below, like a ghost shimeji.
- **More movement:** she no longer stands still.
- Capri sees your screen.
- The chat no longer freezes.
- She picks a better model on her own.
- Your AI key no longer gets erased.
- She talks more like Capri.

## 1.4.1

- No more dead zones next to Capri.
- Updating from the app works on more phones.

## 1.4.0

- **Animated cards:** your notification cards slide in with a glitch and leave the same way, instead of popping in and out.
- The music bar isn’t always there anymore.
- **New “Commands” tab:** everything you can ask Capri, out loud or typed in her chat, with examples.
- Update from the app again.
- System notice when there’s a new version.
- **Folded news:** each version shows closed, with how many changes it brings; tap it to read it.
- Smoother “Talk to her”.
