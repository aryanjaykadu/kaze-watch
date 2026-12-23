# Kaze

A little offline music player that lives in a painted world. Every song has its own place, from a summer meadow to first snow, and a small listener who sleeps until you press play.

**[Open Kaze](https://aryanjaykadu.github.io/kaze-watch/)**. On an iPhone, open it in Safari and choose **Share → Add to Home Screen**. On Android or a computer, tap the download button in the top corner.

## What it does

- Plays your own MP3, M4A, FLAC, WAV and OGG files with no internet. They stay on your device.
- Finds free music and saves it: Creative Commons albums from the Internet Archive, and Audius songs whose artists allow downloads.
- Plays YouTube and YouTube Music links in YouTube's own player. These stream and can't be saved.
- Dresses up the sound. A bear costume makes a song slow and warm, an octopus puts it under the sea, and you can describe anyone, such as "a tired wizard in the rain".
- Finds songs by feeling. Search your library for "rainy lonely night" and Kaze listens to your music, on your device, to answer.
- Has shuffle, repeat, likes, a sleep timer and timed lyrics, and works with lock screen, headphone and Apple Watch Now Playing buttons.

Searching for free music contacts the Internet Archive and Audius. Lyrics are looked up on LRCLIB only when you open them, which sends the song's title and artist. YouTube is contacted only when you play a YouTube link. Nothing else leaves your device.

## Get it

### iPhone

Open [Kaze](https://aryanjaykadu.github.io/kaze-watch/) in Safari, tap **Share**, then **Add to Home Screen**. No Mac or App Store needed. On a paired Apple Watch, Now Playing can play, pause and skip.

### Android phone

Open the same page in Chrome and choose **Install**, or download [kaze-android.apk](https://github.com/aryanjaykadu/kaze-watch/releases/latest/download/kaze-android.apk). Android asks you to allow installs from your browser the first time.

### Android watch

For Wear OS 3 or newer. Watches have no way to open an app file themselves, so a computer sends it over Wi-Fi, once.

1. Download [kaze-android-watch.apk](https://github.com/aryanjaykadu/kaze-watch/releases/latest/download/kaze-android-watch.apk) and Google's [platform tools](https://developer.android.com/tools/releases/platform-tools) on the computer.
2. On the watch, open **Settings → About → Versions** and tap **Build number** seven times. Menu names vary a little between makers.
3. In **Settings → Developer options**, turn on **ADB debugging** and **Wireless debugging**, then tap **Pair new device**.
4. On the computer, use the two addresses and the code that the watch shows:

   ```
   adb pair 192.168.1.20:37123
   adb connect 192.168.1.20:41234
   adb install kaze-android-watch.apk
   ```
5. Turn wireless debugging off again.

On the watch, swipe to change songs, turn the crown for volume, hold for costumes and swipe up for everything else. **Add your own** shows an address you can open on any phone or computer on the same Wi-Fi to send songs. **Find free music** saves songs straight to the watch.

### Apple Watch, on its own

Apple only allows apps on a watch through the App Store, TestFlight or a Mac with Xcode, so the native app below can't be installed from a web page.

## How it is made

| Folder | What is in it |
| --- | --- |
| `web` | The player for iPhone, Android and computers. React, Material 3 components, and a landscape painted by a shader. |
| `core` | Songs, forms and models shared by every version. |
| `android` | The Android phone app and the native Android watch app. |
| `ai` | Training for the model that turns a description into music, sound and a body. |
| `tools` | The code that composed the built-in songs. |
| `Watch`, `Phone`, `Shared` | The native Apple Watch app and its iPhone companion. |

Run the web player with `npm install` and `npm run dev` inside `web`. For Android, build the web player first, then run `./gradlew assembleDebug` inside `android`.

The listening model is [LAION CLAP](https://huggingface.co/laion/clap-htsat-unfused) with its weights stored in 8 bits. The description model is [MiniLM](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) with a new head. On characters it was never taught, the right kind of music is in its top three choices about 73% of the time, where guessing gives 30%. Both models are Apache-2.0. Components and icons are Google's [Material Web](https://github.com/material-components/material-web) and Material Symbols, also Apache-2.0. The typeface is Zen Maru Gothic, under the SIL Open Font License. The world and the characters are drawn in code for Kaze.

---

## Native Apple Watch app

[![Build Kaze](https://github.com/aryanjaykadu/kaze-watch/actions/workflows/build.yml/badge.svg)](https://github.com/aryanjaykadu/kaze-watch/actions/workflows/build.yml)

Kaze plays MP3s stored on your Apple Watch. Put songs on the watch from your iPhone or a direct download, then leave the phone at home. The two libraries are independent. The watch includes eleven songs composed for Kaze.

### Get music onto the watch

For an example download, copy the link to [At the Waterline.mp3](https://raw.githubusercontent.com/aryanjaykadu/kaze-watch/refs/heads/codex/kaze-watch/Resources/Waterline.mp3) into the iPhone app. The same recording is already bundled on the watch.

- **From iPhone** — Open both apps once. On the phone, tap **Import from Files**, select one or more MP3s, then tap the watch icon next to a track. Keep the devices nearby while Watch Connectivity delivers the file. Transfers are scheduled by the system. A queued transfer can be cancelled.
- **On the watch** — Swipe right from Now Playing to **On Watch**, choose **Download MP3**, and enter a direct HTTPS file URL. A URL can also be entered on iPhone, then sent to the watch after downloading. Downloads can continue in the background. The server must return an MP3 under 150 MB. Streaming service pages, protected downloads and playlists aren’t supported.
- **Before going offline** — Look for the title in **On Watch**. Tap it to play. Pair Bluetooth headphones if the watch asks for a playback route. Speaker support depends on the model and watchOS version. Swipe left on an imported row to remove that device’s copy.

### Controls

The center page shows the current song. Tap play, pause, previous, next or the heart. Turn the Digital Crown on this page to adjust player volume. Swipe left for 15-second jumps, shuffle and repeat. The previous button restarts the song after the first three seconds. Playback position and likes are saved locally. Headset controls and system Now Playing metadata are supported.

### Install from source

This is an Xcode project, not an App Store or TestFlight release. You need a Mac with Xcode 16 or later that supports your installed device versions, an Apple account for development signing, an iPhone on iOS 17 or later and an Apple Watch on watchOS 10 or later. The project uses only Apple frameworks.

1. Clone this repository and open `Kaze.xcodeproj`. Install the iOS and watchOS platforms if prompted.
2. In `Kaze.xcconfig`, give `KAZE_ID` a unique reverse-domain value. Both targets and the companion identifier use this single value.
3. Under **Signing & Capabilities**, select your development team for both **Kaze** and **KazeWatch**. Keep automatic signing enabled.
4. Connect your paired iPhone to Xcode. Follow Apple’s [Developer Mode instructions](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device/) for both devices when prompted.
5. Run the **Kaze** scheme on iPhone, then **KazeWatch** on the paired watch. Open the app on both devices. The demo track can be played immediately on the watch.

The [macOS workflow](.github/workflows/build.yml) builds the unsigned Release apps with Xcode and checks the embedded demo resource. It does not install an app or exercise audio hardware. Apple requires [physical devices for Watch Connectivity file transfers](https://developer.apple.com/documentation/watchconnectivity/transferring-data-with-watch-connectivity).

### Storage and privacy

Music, reduced-size cover artwork and metadata are stored in the app’s Application Support directory. The player uses file contents to detect duplicates. Files selected through the picker are copied. Deleting a Kaze copy leaves the source file alone. Download URLs go directly to the selected file host. Kaze has no analytics, accounts or application server.

### Source

- [Watch](Watch) — watchOS playback, audio session, remote commands, library, player and settings
- [Phone](Phone) — iOS Files picker, download controls and Watch Connectivity sender
- [Shared](Shared) — persistent library, MP3 validation, artwork and background transfers
- [MIT license](LICENSE)
