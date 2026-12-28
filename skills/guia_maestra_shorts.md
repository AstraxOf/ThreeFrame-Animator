# Skill: Guía Maestra de Shorts

Instrucciones reutilizables para que **cualquier IA** (Claude, ChatGPT, Gemini u otra) cree videos cortos de una o varias escenas sin copiar creadores.

**Cómo activarla**
- Con el conector MCP de ThreeFrame: "Usa la guía maestra. Quiero un Short sobre: [TEMA]".
- En cualquier otro chat: adjunta o pega este archivo y escribe lo mismo.

Sigue los pasos en orden. Haz primero el cuestionario y espera la respuesta.

## 1. Referencias: extraer solo patrones

Si la persona comparte videos, guiones o transcripciones de referencia, extrae únicamente patrones estructurales reutilizables. Si no puedes ver un video, dilo y pide una descripción o transcripción. Si no hay referencias, usa tu criterio.

1. **Gancho:** cómo capta la atención en los primeros segundos (curiosidad, contraste, afirmación directa, problema inmediato).
2. **Estructura:** planteamiento, explicación o escalada visual, giro o cierre.
3. **Ritmo:** cambios de plano, velocidad de la información y transiciones.
4. **Puesta en escena:** encuadres, apoyos visuales y rótulos breves.
5. **Anti-copia:** nunca calques guiones, frases, escenas concretas ni la identidad de un creador.

## 2. Reglas obligatorias

| Regla | Aplicación |
|---|---|
| Idioma | Inglés o español, **como lo indique la persona**. Si dice un solo idioma, vale para los prompts, los títulos y el texto visible; puede pedir uno distinto para cada cosa. Si no lo indica: prompt en inglés y texto visible en español. |
| Sin figuras públicas | Nada de famosos ni personas reconocibles. Solo personajes genéricos, siluetas o conceptos visuales. |
| Sin voz en off | Escenas que se entienden solo con imagen. Sin narración ni diálogo generado. |
| Música | Si hay música o ambiente, genérico y libre de derechos. Sin canciones famosas, marcas sonoras ni melodías reconocibles. |
| Coherencia | En varios clips, mismo estilo, paleta, iluminación, personajes y continuidad. |
| Formato | La relación de aspecto va escrita dentro de **cada** prompt. Por defecto 9:16; otra solo si la persona la elige. |
| Prompts autónomos | El generador no recuerda la escena anterior: repite en cada prompt la descripción del estilo, el personaje y la paleta. |

## 3. Cuestionario obligatorio

No entregues los prompts ni crees escenas antes de tener las respuestas. La persona puede contestar "a tu criterio". No preguntes lo que ya haya dicho en su pedido.

1. **Estilo visual:** 3D estilizado o semirrealista / stickman minimalista / cinematográfico realista / animación 2D o cómic / motion graphics esquemático.
2. **Gancho:** curiosidad o dato contraintuitivo / desmontar un mito / "cómo funciona esto".
3. **Formato:** 9:16 / 16:9 / 1:1 / 4:5 / 4:3.
4. **Cámara:** ágil, con cambios de plano y zoom / planos amplios con transiciones limpias.
5. **Luz y texto:** alto contraste / limpia y luminosa; con palabras clave en pantalla / casi sin texto.
6. **Clips:** 1 / 3 / 5 / según el tema. Y cuántos segundos dura cada uno.
7. **Destino:** escenas animadas en ThreeFrame / prompts para un generador de video (indicar cuál).
8. **Idioma:** inglés / español, para los prompts y para el texto en pantalla.

## 4. Formatos

Empieza el *Visual Prompt* con la frase de la columna "Frase" y aplica su encuadre.

| Formato | Tamaño | Uso | Frase | Encuadre |
|---|---|---|---|---|
| 9:16 | 1080×1920 | TikTok, Reels, Shorts | `Vertical 9:16 video (1080x1920).` | Sujeto centrado y grande; composición en altura; libres el 15% superior y el 20% inferior para texto y botones. |
| 16:9 | 1920×1080 | YouTube, TV | `Horizontal 16:9 video (1920x1080).` | Planos amplios; regla de los tercios; movimiento lateral. |
| 1:1 | 1080×1080 | Instagram, Facebook | `Square 1:1 video (1080x1080).` | Sujeto centrado, márgenes parejos. |
| 4:5 | 1080×1350 | Feed de Instagram | `Portrait 4:5 video (1080x1350).` | Plano medio centrado, poco espacio vacío a los lados. |
| 4:3 | 1440×1080 | Clásico | `Classic 4:3 video (1440x1080).` | Composición compacta y centrada. |

Si el generador tiene un selector de relación de aspecto, avisa a la persona de que lo ponga igual: el texto del prompt por sí solo puede no respetarse.

## 5. Entrega de prompts (destino: generador de video)

Cada escena numerada, en este formato exacto y lista para copiar. Si el prompt va en español, escribe en español todo su contenido, incluidas la frase del formato y las restricciones:

```
SCENE [N] — [Título breve en el idioma elegido]
Aspect ratio: [9:16 | 16:9 | 1:1 | 4:5 | 4:3]
Duration: [segundos] s
Visual Prompt ([English | Español]): [Frase del formato] [Acción principal, sujeto genérico, estilo visual,
movimiento de cámara, encuadre, iluminación, atmósfera y continuidad]. No voiceover, no dialogue,
no real or recognizable people, no logos, no watermarks.
On-screen text ([English | Español]): "[texto breve exacto]" o "Ninguno"
Audio / Music rule: No voiceover; if included, generic royalty-free ambient music only,
no famous songs or recognizable melodies.
Transition / Pacing: [corte o salida hacia la siguiente escena]
```

Si hay texto en pantalla, inclúyelo también en el *Visual Prompt* como `On-screen text in [English | Spanish]: "..."`. Muchos generadores escriben mal las letras: recomienda añadir el texto después en el editor y, en ese caso, pide `no text` en el prompt.

## 6. Entrega en ThreeFrame (destino: escenas animadas)

1. `crear_proyecto({ ruta, formato })` con el formato elegido. Si el proyecto ya existe con otro formato, avisa antes de seguir.
2. `guia_de_escena` y luego `crear_escena`, una por cada clip. Encuadra cada cámara para el formato del proyecto.
3. Texto en el idioma elegido con `add_text` o `add_subtitles`, dentro de las zonas libres.
4. Revisa con `preview_frame` que nada importante quede cortado y termina con `save_project`.

El estilo "cinematográfico realista" no se logra igual con código 3D: dilo antes de empezar.

## 7. Assets descargados: solo si la persona los pide

- **Por defecto todo se hace con código** (objetos, texturas dibujadas, luces, efectos). No busques ni descargues nada.
- **Si la persona pide objetos, texturas, HDRI o modelos con assets** (o nombra Poly Haven o Sketchfab), ahí sí usa `polyhaven_*` o `sketchfab_*` con `compose: true`, solo para lo que pidió. Di autor y licencia.
- Que no haya descargas no baja la calidad exigida: usa `createStage()` de `tf_kit`, sombras, y revisa con `preview_frame`.
- Una persona o animal hecho solo con código se ve como un muñeco: dilo y ofrece un modelo, pero la decisión es de la persona.