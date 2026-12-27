<div align="center">

<img src="icono.png" width="96" alt="ThreeFrame Animator">

# ThreeFrame Animator

**Convierte escenas de Three.js en videos: un editor de escritorio con línea de tiempo, tu propia IA por MCP y exportación a MP4.**

[![English](https://img.shields.io/badge/English-Click-2563eb?style=flat-square)](README.md)
[![Español](https://img.shields.io/badge/Español-Clic-eab308?style=flat-square)](README.es.md)

![Licencia MIT / Apache 2.0](https://img.shields.io/badge/licencia-MIT%20%7C%20Apache%202.0-blue?style=flat-square)
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?style=flat-square&logo=windows&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-LTS-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-escenas-000000?style=flat-square&logo=threedotjs&logoColor=white)
![FFmpeg](https://img.shields.io/badge/FFmpeg-GPL%20v3-007808?style=flat-square&logo=ffmpeg&logoColor=white)

[![Telegram](https://img.shields.io/badge/Telegram-Canal-26A5E4?style=flat-square&logo=telegram&logoColor=white)](https://t.me/AstraxMCP)
[![YouTube](https://img.shields.io/badge/YouTube-@AstraxOf-FF0000?style=flat-square&logo=youtube&logoColor=white)](https://youtube.com/@AstraxOf)
[![Sitio web](https://img.shields.io/badge/astrabots.pro-0f766e?style=flat-square&logo=googlechrome&logoColor=white)](https://astrabots.pro)
[![GitHub](https://img.shields.io/badge/GitHub-AstraxOf-181717?style=flat-square&logo=github)](https://github.com/AstraxOf)

</div>

---

<!-- Añade aquí una demo: <div align="center"><img src="assets/demo.gif" width="700" alt="Demostración de ThreeFrame Animator"></div> -->

> **ThreeFrame Animator** carga escenas HTML hechas con Three.js, te deja cortarlas y ordenarlas en una línea de tiempo con audio, imágenes, video y texto, y exporta el resultado en MP4. Puedes editar a mano o dejar que lo haga tu IA.

> [!IMPORTANT]
> Una escena es código que se ejecuta en tu ordenador. Abre solo escenas en las que confíes.

## 🧩 Cómo funciona

| Pieza | Qué es |
|---|---|
| 🎬 **Escenas** | Archivos HTML con Three.js. Cada una puede declarar partes (cielo, carretera, coche, cámaras…). |
| ✂️ **Editor** | Línea de tiempo donde cada parte y cámara es un clip que puedes mover, recortar y ajustar. |
| 🤖 **Conector MCP** | Opcional. Permite que tu IA cree escenas y edite la línea de tiempo. |
| 📦 **Exportación** | Dibuja cuadro a cuadro y codifica a MP4 con FFmpeg. |

## ✨ Funciones

- Formatos 9:16, 16:9, 1:1, 4:5 y 4:3.
- Ajustes por parte: visibilidad, posición, giro, tamaño y velocidad.
- Ajustes de imagen de la escena: zoom, posición, opacidad, brillo, contraste, saturación y fundidos.
- Cámaras, texto y subtítulos (`.srt` / `.vtt`).
- Transiciones manuales: arrastra una sobre un corte y mueve su marca en el clip para cambiar la duración.
- Recursos CC0 gratuitos de [Poly Haven](https://polyhaven.com) y modelos 3D de [Sketchfab](https://sketchfab.com) (necesita tu propio token).
- Exportación a 720p o 1080p, 30 o 60 fps, con NVIDIA, Intel, AMD o el procesador.
- Interfaz en inglés y español.

## ✅ Qué necesitas

| Requisito | Notas |
|---|---|
| **Windows 10 u 11** | No se ha probado en macOS ni Linux. |
| **Node.js (LTS)** | Si falta, `ABRIR_EDITOR.bat` ofrece instalarlo. |
| **Internet** | Para la primera instalación, y porque las escenas cargan Three.js desde la web. |

## 🚀 Instalación

1. Descarga el proyecto (**Code → Download ZIP**) y descomprímelo, o clónalo:

   ```bash
   git clone https://github.com/AstraxOf/ThreeFrame-Animator.git
   ```

2. Haz doble clic en **`ABRIR_EDITOR.bat`**. La primera vez instala todo (incluido Node.js si falta, preguntando antes) y abre el editor.

Desde una terminal también puedes usar `npm install` y luego `npm start`.

### 🔄 Actualizaciones automáticas

Cada vez que abres el editor, se descarga lo último publicado en este repositorio. Sin internet, abre con la versión que ya tienes. Si es un `git clone` con cambios tuyos o en otra rama, no se toca nada.

## 🎞️ Tu primer video

1. Crea un proyecto nuevo o abre una carpeta con tus escenas.
2. Arrastra escenas y audio a la línea de tiempo.
3. Selecciona un clip y ajústalo en el panel derecho.
4. Pulsa **Exportar video**.

## ⌨️ Atajos

| Tecla | Acción |
|---|---|
| `Espacio` | Reproducir o pausar |
| `←` `→` | Un cuadro atrás o adelante |
| `Inicio` | Ir al principio |
| `V` / `C` | Seleccionar / cuchilla |
| `S` | Dividir en el cabezal |
| `T` | Añadir texto |
| `Supr` | Eliminar la selección |
| `Ctrl+Z` | Deshacer |
| `Ctrl+A` | Seleccionar todo |
| `Ctrl+N` / `Ctrl+O` / `Ctrl+S` | Nuevo / abrir / guardar proyecto |

## 🤖 Conecta tu IA (MCP)

1. En el editor, abre **Conector MCP** y pulsa **Activar**.
2. Elige tu cliente: **Claude Code**, **Claude Desktop**, **servers.json** o **HTTP**.
3. Pulsa **Copiar** y pégalo donde indica el panel.

Deja el editor abierto mientras la IA trabaja. El conector solo escucha en `127.0.0.1` y exige una clave.

## 🧱 Cómo escribir una escena

Una escena es un solo archivo HTML. Declara sus partes en un bloque JSON y registra cada objeto:

```html
<script type="application/json" id="tf-parts">
{ "parts": [
  { "id": "carretera", "name": "Carretera",        "type": "road",   "start": 0, "duration": 12 },
  { "id": "cam_a",     "name": "Cámara principal", "type": "camera", "start": 0, "duration": 4 }
] }
</script>
```

```js
TF.part('carretera', grupoCarretera);             // objeto, update(tiempo) opcional
TF.cam('cam_a', t => camera.position.set(t, 3, 8));
(function frame() { requestAnimationFrame(frame); TF.apply(); renderer.render(scene, camera); })();
```

En [`plantilla_escena.html`](plantilla_escena.html) hay un ejemplo completo.

## 🩺 ¿Algo no funciona?

| Síntoma | Solución |
|---|---|
| El `.bat` se cierra o falla | Comprueba que `node --version` responde en una terminal. |
| Una escena sale en negro | Revisa tu conexión a internet. |
| La IA no se conecta | Abre el editor, activa el conector y vuelve a copiar la configuración. |
| Moví la carpeta del proyecto | Vuelve a copiar la configuración en tu IA. |

## 🤝 Comunidad

Los issues y pull requests son bienvenidos.

[![Canal de Telegram](https://img.shields.io/badge/Telegram-Canal%20oficial-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/AstraxMCP)
[![YouTube](https://img.shields.io/badge/YouTube-@AstraxOf-FF0000?style=for-the-badge&logo=youtube&logoColor=white)](https://youtube.com/@AstraxOf)
[![Creador en Telegram](https://img.shields.io/badge/Creador-@RufusOficial-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://t.me/RufusOficial)
[![Correo](https://img.shields.io/badge/Correo-avpn497%40gmail.com-EA4335?style=for-the-badge&logo=gmail&logoColor=white)](mailto:avpn497@gmail.com)

## ⚖️ Licencias

El código de este proyecto se ofrece bajo **[MIT](LICENSE-MIT)** o **[Apache 2.0](LICENSE)**, a tu elección.

La exportación de video usa **FFmpeg**, instalado mediante `ffmpeg-static`, con licencia **[GPL v3](LICENSE-FFMPEG)**. Más detalles en [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

<div align="center">

Hecho con 💙 por Rufus · [@AstraxOf](https://github.com/AstraxOf) · [astrabots.pro](https://astrabots.pro)

**[Licencia MIT](LICENSE-MIT)** · **[Licencia Apache 2.0](LICENSE)** · **[FFmpeg GPL v3](LICENSE-FFMPEG)**

</div>
