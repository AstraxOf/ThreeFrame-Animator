// Text returned by the guia_de_escena tool: everything an AI needs to write a scene
const fs = require('fs'), path = require('path');

const RULES = `# Cómo convertir un guion en una escena de ThreeFrame

## Flujo
1. Sin proyecto: crear_proyecto({ ruta: "nombre", formato }) (queda abierto). Con uno existente: listar_proyectos y open_project u open_folder.
   No necesitas otras herramientas de archivos: leer_archivo, escribir_archivo, listar_archivos y crear_carpeta están aquí.
   Solo se permiten la carpeta base, las carpetas que la persona eligió en el editor y la abierta.
2. Divide el guion en partes y cortes de cámara con sus tiempos.
3. crear_escena({ carpeta, nombre, codigo, partes, duracion }). Si devuelve un error, corrige justo eso y reintenta: no se guarda nada a medias.
4. Revisa varios instantes con preview_frame.
5. Termina con save_project (el proyecto no se guarda solo).
6. Ajusta con modificar_parte (código o tiempos de UNA parte) o update_clip (mover, recortar, ocultar una tira).
Para cambiar una escena ya creada usa modificar_parte; crear_escena con reemplazar:true solo si cambias casi todo.

## Una sola escena HTML, varias partes
No hagas un HTML por parte: se perderían sombras y reflejos. Declara las partes en partes[] (o en el bloque
<script type="application/json" id="tf-parts">):
  { id, name, type, start, duration }   // segundos dentro de la escena
type: sky (cielo y terreno), road, vegetation, decor, car, effects, camera, other.
Orden de partes[] = orden de las pistas, de abajo hacia arriba. Cada cámara es un corte; no pueden solaparse.

## Reglas del código
- HTML completo con <head>, un canvas dentro de <div id="stage"> y Three.js por importmap, con "three" y "three/addons/".

## Estándar profesional (obligatorio en crear_escena)
- Importa el escenario común: import { createStage, mat, mesh, contactShadow, particles, smooth, loadModel } from 'app://ed/tf_kit.js';
  const stage = await createStage(); usa stage.scene, stage.camera, stage.skyDome() y dibuja con stage.render().
  Ya trae IBL, ACESFilmic, exposición, niebla ligada al horizonte, sol con sombras y bloom. No crees otro renderer ni otras luces base.
- Todo vehículo (parte type car) lleva contactShadow(grupoDelVehiculo, { x: largo, z: ancho }) dentro de sus marcadores.
- Cámaras con smooth(fnPosicion, now) para el amortiguado; fnPosicion(t) devuelve un Vector3 nuevo. Nunca lerp contra el cuadro anterior.
- Polvo, humo o chispas: particles(grupo, { emitter: t => vector }) y llama a su update(t).
- El aspecto va en tf-parts: "look": "cine" | "neutro" | "atardecer" | "noche" | "estudio", o { "preset": ..., "exposure", "bloom", "fogNear", "fogFar", "hdri", "hdriBackground" }.
  Para cambiarlo sin tocar el código usa set_look.
- Modelos y HDRI: polyhaven_add o sketchfab_add con compose: true descargan el archivo y devuelven src (no crean otra escena).
  const m = await loadModel(src, { size: 4 }); grupo.add(m.object); TF.part('coche', grupo, t => m.update(t));
  El HDRI (.hdr) se aplica con set_look({ nombre, hdri: src }).
- El código de CADA parte va entre las líneas  // <parte:ID>  y  // </parte:ID>  (una sola vez cada una).
- Partes visibles: mete TODOS sus objetos en un THREE.Group y llama TF.part('ID', grupo, update). update es opcional:
  update(t, now) con t = segundos desde que empieza su tira, now = segundos de la escena.
- Cámaras: TF.cam('ID', (t, now) => { posiciona la cámara }). Siempre fija posición, lookAt y fov completos.
- El bucle: (function frame(){ requestAnimationFrame(frame); TF.apply(); renderer.render(scene, camera); })();
- Todo debe calcularse a partir de t/now. Nada de getDelta(), acumuladores (x += ...), setTimeout ni eventos:
  el editor salta a cualquier instante, hacia delante y hacia atrás.
- Como las tiras se mueven y recortan, no des por hecho que otra parte está visible.
- El cielo debe ser geometría dentro de su grupo (una cúpula), no scene.background, para poder ocultarlo.
- Las luces compartidas van fuera de las partes. Recursos propios: rutas relativas dentro de la carpeta abierta.
- Canvas al tamaño de la ventana (innerWidth/innerHeight); el formato habitual es vertical 9:16, encuadra para eso.
- Texto opcional: un elemento .badge (título) y .subtitle-text (subtítulo) en el HTML; el editor los dibuja encima.

## Calidad: tú decides qué técnica usar en cada escena
Meta: shorts y animaciones que se vean profesionales. Elige solo lo que la escena pida; todo sale de 'app://ed/tf_kit.js'.
- Instanciado, instanced(grupo, geometria, material, cantidad, (dummy, i, random, t) => {}): siempre que un objeto se repita muchas veces (árboles, postes, ventanas, piedras, público lejano).
- Texturas PBR: en superficies que ocupan mucha pantalla o se ven de cerca (suelo, muros, madera, metal). polyhaven_add({ type textures, compose: true }) devuelve src; luego await pbr(src, { repeat: 8 }).
- Reflejos planares, reflectiveFloor(grupo, { width, depth, strength }): solo piso mojado, agua, hielo o vitrina. Máximo uno: dibuja la escena dos veces.
- Bloom emisivo, glow(color, intensidad): neones, faros, pantallas, ventanas de noche. No hagas brillar superficies grandes.
- Luz volumétrica, lightBeam(grupo, { from, to, radius }): noche, niebla, faros, escenarios. Pocos haces y sutiles; de día casi nunca.
- Corrección de color: ya viene en cada look. Ajusta con "grade": { "saturation", "contrast", "warmth", "vignette" } solo si el tono del guion lo pide.

## Personajes, modelos y movimiento (se exige)
- Personas y animales: SIEMPRE un modelo real y animado (sketchfab_search, mira sketchfab_preview, sketchfab_add con compose: true). Prohibido armarlos con cilindros, esferas o cajas. Su parte lleva type character.
- Si no encuentras un modelo digno o falta el token de Sketchfab, díselo a la persona; no entregues un muñeco improvisado.
- Vehículos y objetos protagonistas: también modelos reales cuando existan.
- Declara cada personaje, vehículo y objeto grande con solid(grupo, { name }). El editor rechaza la escena si se atraviesan, flotan, se hunden o dan saltos.
- Rutas: const ruta = track([[t, x, y, z], ...]); luego follow(grupo, ruta, t, { model, clip: 'walk', idle: 'idle', pace }). Mira model.clips para saber qué animaciones trae. Ajusta pace para que los pies no resbalen y forward si el modelo camina de lado o de espaldas.
- Nada de movimientos bruscos, giros instantáneos ni poses T. Empieza y termina suave; las cámaras con smooth() y encuadre 9:16 que no corte cabezas.
- Antes de terminar revisa con preview_frame el inicio, la mitad y el final de CADA cámara: anatomía, pies en el suelo, nada encimado, sujeto bien encuadrado y legible. Corrige lo que se vea mal.

## Plantilla que funciona (cópiala y adáptala)
`;

module.exports = () => RULES + '```html\n' + fs.readFileSync(path.join(__dirname, 'plantilla_escena.html'), 'utf8') + '\n```\n';
