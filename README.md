<div align="center">

<img src="icono.png" width="96" alt="ThreeFrame Animator">

# ThreeFrame Animator

**Turn Three.js scenes into videos: a desktop editor with a timeline, your own AI through MCP, and MP4 export.**

[![English](https://img.shields.io/badge/English-Click-2563eb?style=flat-square)](README.md)
[![Español](https://img.shields.io/badge/Español-Clic-eab308?style=flat-square)](README.es.md)

![License MIT / Apache 2.0](https://img.shields.io/badge/license-MIT%20%7C%20Apache%202.0-blue?style=flat-square)
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?style=flat-square&logo=windows&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-LTS-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-scenes-000000?style=flat-square&logo=threedotjs&logoColor=white)
![FFmpeg](https://img.shields.io/badge/FFmpeg-GPL%20v3-007808?style=flat-square&logo=ffmpeg&logoColor=white)

[![Telegram](https://img.shields.io/badge/Telegram-Channel-26A5E4?style=flat-square&logo=telegram&logoColor=white)](https://t.me/AstraxMCP)
[![YouTube](https://img.shields.io/badge/YouTube-@AstraxOf-FF0000?style=flat-square&logo=youtube&logoColor=white)](https://youtube.com/@AstraxOf)
[![Website](https://img.shields.io/badge/astrabots.pro-0f766e?style=flat-square&logo=googlechrome&logoColor=white)](https://astrabots.pro)
[![GitHub](https://img.shields.io/badge/GitHub-AstraxOf-181717?style=flat-square&logo=github)](https://github.com/AstraxOf)

</div>

---

<!-- Add a demo here: <div align="center"><img src="assets/demo.gif" width="700" alt="ThreeFrame Animator demo"></div> -->

> **ThreeFrame Animator** loads HTML scenes made with Three.js, lets you cut and arrange them on a timeline with audio, images, video and text, and exports the result as MP4. You can edit by hand or let your AI do it.

> [!IMPORTANT]
> A scene is code that runs on your computer. Open only scenes you trust.

## 🧩 How it works

| Piece | What it is |
|---|---|
| 🎬 **Scenes** | HTML files with Three.js. Each one can declare parts (sky, road, car, cameras…). |
| ✂️ **Editor** | Timeline where every part and camera is a clip you can move, trim and adjust. |
| 🤖 **MCP connector** | Optional. Lets your AI create scenes and edit the timeline. |
| 📦 **Export** | Renders frame by frame and encodes to MP4 with FFmpeg. |

## ✨ Features

- Formats 9:16, 16:9, 1:1, 4:5 and 4:3.
- Per part settings: visibility, position, rotation, size and speed.
- Scene picture settings: zoom, position, opacity, brightness, contrast, saturation and fades.
- Cameras, text and subtitles (`.srt` / `.vtt`).
- Manual transitions: drag one onto a cut and drag its marker on the clip to set the duration.
- Free CC0 assets from [Poly Haven](https://polyhaven.com) and 3D models from [Sketchfab](https://sketchfab.com) (needs your own token).
- Export at 720p or 1080p, 30 or 60 fps, using NVIDIA, Intel, AMD or the processor.
- Interface in English and Spanish.

## ✅ What you need

| Requirement | Notes |
|---|---|
| **Windows 10 or 11** | macOS and Linux have not been tested. |
| **Node.js (LTS)** | `ABRIR_EDITOR.bat` offers to install it if it is missing. |
| **Internet** | For the first install, and because scenes load Three.js from the web. |

## 🚀 Installation

1. Download the project (**Code → Download ZIP**) and unzip it, or clone it:

   ```bash
   git clone https://github.com/AstraxOf/ThreeFrame-Animator.git
   ```

2. Double-click **`ABRIR_EDITOR.bat`**. The first run installs everything (including Node.js if it is missing, after asking) and then opens the editor.

From a terminal you can also use `npm install` and then `npm start`.

### 🔄 Automatic updates

Every time you open the editor, it downloads the latest version of this repository. Without internet it opens with the version you have. A `git clone` with local changes or on another branch is left untouched.

## 🎞️ Your first video

1. Create a new project or open a folder with your scenes.
2. Drag scenes and audio onto the timeline.
3. Select a clip and adjust it in the right panel.
4. Click **Export video**.

## ⌨️ Shortcuts

| Key | Action |
|---|---|
| `Space` | Play or pause |
| `←` `→` | One frame back or forward |
| `Home` | Go to the start |
| `V` / `C` | Select / blade |
| `S` | Split at the playhead |
| `T` | Add text |
| `Delete` | Delete the selection |
| `Ctrl+Z` | Undo |
| `Ctrl+A` | Select all |
| `Ctrl+N` / `Ctrl+O` / `Ctrl+S` | New / open / save project |

## 🤖 Connect your AI (MCP)

1. In the editor, open **MCP connector** and click **Activate**.
2. Choose your client: **Claude Code**, **Claude Desktop**, **servers.json** or **HTTP**.
3. Click **Copy** and paste it where the panel says.

Keep the editor open while the AI works. The connector only listens on `127.0.0.1` and requires a key.

## 🧱 Writing a scene

A scene is one HTML file. It lists its parts in a JSON block and registers each object:

```html
<script type="application/json" id="tf-parts">
{ "parts": [
  { "id": "road",  "name": "Road",        "type": "road",   "start": 0, "duration": 12 },
  { "id": "cam_a", "name": "Main camera", "type": "camera", "start": 0, "duration": 4 }
] }
</script>
```

```js
TF.part('road', roadGroup);                       // object, optional update(time)
TF.cam('cam_a', t => camera.position.set(t, 3, 8));
(function frame() { requestAnimationFrame(frame); TF.apply(); renderer.render(scene, camera); })();
```

See [`plantilla_escena.html`](plantilla_escena.html) for a complete example.

## 🩺 Something not working?

| Symptom | Fix |
|---|---|
| The `.bat` closes or fails | Check that `node --version` works in a terminal. |
| A scene stays black | Check your internet connection. |
| The AI cannot connect | Open the editor, activate the connector and copy the configuration again. |
| I moved the project folder | Copy the configuration into your AI again. |

## 🤝 Community

Issues and pull requests are welcome.

[![Telegram Channel](https://img.shields.io/badge/Telegram-Official%20channel-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/AstraxMCP)
[![YouTube](https://img.shields.io/badge/YouTube-@AstraxOf-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://youtube.com/@AstraxOf)
[![Creator on Telegram](https://img.shields.io/badge/Creator-@RufusOficial-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/RufusOficial)
[![Email](https://img.shields.io/badge/Email-avpn497%40gmail.com-EA4335?style=for-the-badge&logo=gmail&logoColor=white)](mailto:avpn497@gmail.com)

## ⚖️ Licenses

The code of this project is available under **[MIT](LICENSE-MIT)** or **[Apache 2.0](LICENSE)**, at your choice.

Video export uses **FFmpeg**, installed through `ffmpeg-static`, which is licensed under **[GPL v3](LICENSE-FFMPEG)**. Details in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

<div align="center">

Made with 💙 by Rufus · [@AstraxOf](https://github.com/AstraxOf) · [astrabots.pro](https://astrabots.pro)

**[MIT License](LICENSE-MIT)** · **[Apache License 2.0](LICENSE)** · **[FFmpeg GPL v3](LICENSE-FFMPEG)**

</div>
