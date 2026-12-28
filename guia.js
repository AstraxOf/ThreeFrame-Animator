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
- Modelos y HDRI (solo si la persona los pide): polyhaven_add o sketchfab_add con compose: true descargan el archivo y devuelven src (no crean otra escena).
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
- Canvas al tamaño de la ventana (innerWidth/innerHeight); encuadra para el formato del proyecto (9:16, 16:9, 1:1, 4:5 o 4:3; por defecto 9:16).
- Texto opcional: un elemento .badge (título) y .subtitle-text (subtítulo) en el HTML; el editor los dibuja encima.

## Calidad: tú decides qué técnica usar en cada escena
Meta: shorts y animaciones que se vean profesionales. Elige solo lo que la escena pida; todo sale de 'app://ed/tf_kit.js'.
- Instanciado, instanced(grupo, geometria, material, cantidad, (dummy, i, random, t) => {}): siempre que un objeto se repita muchas veces (árboles, postes, ventanas, piedras, público lejano).
- Texturas PBR (solo si la persona pide descargas; si no, texturas dibujadas en canvas): en superficies que ocupan mucha pantalla o se ven de cerca (suelo, muros, madera, metal). polyhaven_add({ type textures, compose: true }) devuelve src; luego await pbr(src, { repeat: 8 }).
- Reflejos planares, reflectiveFloor(grupo, { width, depth, strength }): solo piso mojado, agua, hielo o vitrina. Máximo uno: dibuja la escena dos veces.
- Bloom emisivo, glow(color, intensidad): neones, faros, pantallas, ventanas de noche. No hagas brillar superficies grandes.
- Luz volumétrica, lightBeam(grupo, { from, to, radius }): noche, niebla, faros, escenarios. Pocos haces y sutiles; de día casi nunca.
- Corrección de color: ya viene en cada look. Ajusta con "grade": { "saturation", "contrast", "warmth", "vignette" } solo si el tono del guion lo pide.

## Regla principal: código primero y rápido
- Por defecto TODO se construye con código (Three.js y tf_kit): escenario, vehículos, objetos, mecánicas, efectos y cámaras. No busques ni descargues nada.
- Usa modelos, texturas o HDRI descargados SOLO cuando la persona lo pida (o ya estén en la escena que está editando).
- Una persona o un animal hecho solo con código se ve como un muñeco. Dilo en una frase antes de hacerlo y ofrece usar un modelo; la persona decide.
- Ve al grano: no preguntes lo que puedes decidir, escribe la escena completa de una vez, revisa solo los instantes clave y entrega. Para cambios pequeños usa modificar_parte, no reescribas la escena.
- Los avisos de calidad no impiden guardar: corrige solo los que se vean.

## Hacerlo bien (revisa antes de decir que está listo)
- Lo que la acción necesita tiene que verse: si alguien sale por una puerta, hay puerta abierta, borde donde apoyar y el cuerpo parte desde ahí.
- Contacto real: mientras un pie, rueda o mano toca algo, calcula su posición para que quede pegado (mide el hueso o la caja del objeto y corrige la posición). Nadie se para en el aire.
- Un impulso es anticipación corta (0.3 a 0.6 s), empuje rápido (0.2 s) y vuelo, sin quedarse congelado en una pose.
- El cuerpo gira en un solo sentido y sin volteretas accidentales. Curvas continuas, sin saltos entre una pose y la siguiente.
- Nada cruza por delante del protagonista (puertas, alas, postes) y la cabeza nunca queda tapada ni cortada.
- Con preview_frame mira cada momento de la acción (antes, durante y después del contacto o impulso), no solo inicio, mitad y final.
- Di con claridad lo que no quedó bien o no puedes lograr. Una animación 3D por código no se ve como video real; no lo prometas.

## Modelos descargados (cuando la persona lo pida)
- sketchfab_search, sketchfab_preview y sketchfab_add con compose: true (o polyhaven_add). Di autor y licencia.
  const m = await loadModel(src, { size: 4 }); grupo.add(m.object); TF.part('coche', grupo, t => m.update(t));
- Si ya hay archivos descargados en la carpeta, reutilízalos (listar_archivos); no vuelvas a bajarlos.
- Personajes animados: mira m.clips; rutas con track() y follow() para que los pies no resbalen.
- Declara los objetos principales con solid(grupo, { name }).

## Modificar modelos y mecánicas (puertas, llantas, piezas)
El archivo original no se toca: los cambios se hacen por código al cargarlo, así se pueden deshacer.
1. Conocer las piezas: en un modificar_parte de prueba, después de loadModel, lanza
   const n = []; m.object.traverse(o => { if (o.isMesh) n.push(o.name + ':' + o.material.name); }); throw new Error('PIEZAS ' + n.join(', '));
   El editor devuelve la lista como error y no guarda nada. Los nombres suelen ser genéricos: confirma cuál es cuál ocultando una y mirando preview_frame.
2. Ocultar lo que sobra (soportes, cuerdas de hangar): pieza.visible = false;
3. Mover una pieza necesita un pivote en el sitio correcto:
   function pivote(pieza, punto) {
     pieza.updateWorldMatrix(true, true);
     const c = punto || new THREE.Box3().setFromObject(pieza).getCenter(new THREE.Vector3());
     const p = new THREE.Group(); pieza.parent.add(p); p.position.copy(pieza.parent.worldToLocal(c.clone())); p.updateWorldMatrix(false, false); p.attach(pieza);
     return p;
   }
   - Puerta que abre y cierra: pivote en la bisagra (un borde, pásalo como punto) y p.rotation.y = 1.6 * abierta(now).
   - Puerta corredera o enrollable: cambia p.position o p.scale según now.
   - Llantas más grandes o pequeñas: const p = pivote(rueda); p.scale.setScalar(1.4); luego ajusta la altura del vehículo para que toquen el suelo.
   - Ruedas y hélices girando: p.rotation en su eje = now * velocidad.
   Los ejes del modelo pueden venir girados: comprueba con preview_frame cuál eje es.
4. Color o material: clona antes de cambiar (pieza.material = pieza.material.clone()).
5. Si la puerta o la pieza está fundida con el resto de la malla no se puede separar: constrúyela con código encima (hueco oscuro, marco y hoja con pivote) y dilo.
6. Agregar piezas (estribos, alerones, cajas, luces): créalas con código como hijas del mismo grupo para que se muevan con el modelo.

## Videos e imágenes ya renderizados o descargados
No se pueden editar las piezas que aparecen dentro de ellos. En la línea de tiempo sí: recortar, dividir, mover, velocidad, zoom, color, opacidad, transiciones, texto y capas encima. Para cambiar una puerta o una llanta, cambia la escena de origen y vuelve a exportar.

## Plantilla que funciona (cópiala y adáptala)
`;

module.exports = () => RULES + '```html\n' + fs.readFileSync(path.join(__dirname, 'plantilla_escena.html'), 'utf8') + '\n```\n';
