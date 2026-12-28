# LaLiga Match Analyzer

Aplicación estática en español para ver qué partidos de Primera División enfrentan a equipos más alejados en la clasificación actual. Las fechas y horas se muestran en Madrid, con cambio de horario automático.

**La copia inicial es una demostración ficticia** de 20 clubes y 380 encuentros. Permite probar los filtros sin credenciales. La primera sincronización correcta sustituye los dos JSON y quita el aviso de demostración. El workflow solo publica tras una descarga válida.

## Probar en local

Abre una terminal en la carpeta que contiene `index.html`. Usa un servidor estático local para que el navegador pueda leer módulos ES y JSON. Abrir el archivo con doble clic puede bloquear esas lecturas.

Con Python 3, por ejemplo, ejecuta `python -m http.server 8000 --bind 127.0.0.1`. Con un JDK que incluya jwebserver puedes usar `jwebserver -b 127.0.0.1 -p 8000`. Abre [localhost](http://127.0.0.1:8000/) en un navegador moderno. Detén el servidor con Ctrl+C. Para publicar en Pages no necesitas ninguna de estas herramientas.

Para sincronizar o probar el código usa Node.js 22 o superior. No hay paquetes que instalar.

```sh
node --test
```

Las pruebas usan `node:test`, un calendario simulado y directorios temporales. No necesitan red ni token. Comprueban fórmulas, desempates, estados, jornadas, filtros, consistencia de los JSON, respuestas HTTP y restauración ante un fallo de escritura.

## Activar GitHub Pages

1. Crea una cuenta en [Football-Data.org](https://www.football-data.org/client/register), selecciona el plan gratuito y guarda la clave que recibas. Revisa las condiciones de atribución y uso de escudos antes de publicar.
2. Sube el proyecto a la raíz de un repositorio público de GitHub para utilizar [Pages con GitHub Free](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). Incluye `.github/workflows/update-and-deploy.yml` y los dos archivos de `data/`. Omite los metadatos de Eclipse y los archivos con credenciales. El sitio y los datos serán públicos.
3. En **Settings → Secrets and variables → Actions → New repository secret**, crea `FOOTBALL_DATA_API_KEY` y pega la clave como valor. No la añadas a una variable pública, al repositorio ni al HTML.
4. En **Settings → Pages → Build and deployment → Source**, selecciona **GitHub Actions**. Habilita Actions y comprueba que las políticas del repositorio permiten al workflow escribir en la rama predeterminada y publicar en el entorno `github-pages`.
5. En **Actions → Actualizar LaLiga y publicar → Run workflow**, selecciona la rama predeterminada e inicia la ejecución. Comprueba los trabajos `update` y `deploy`. El segundo muestra la URL del sitio, normalmente `https://USUARIO.github.io/laliga-match-analyzer/`.
6. Comprueba que desaparece el aviso de demostración, que hay 20 clubes en Clasificación y que puedes ir a una jornada finalizada. Repite el paso 5 para publicar cambios manualmente.

El horario automático es diario a las **04:17 UTC** (05:17 o 06:17 en Madrid). [GitHub puede retrasar o suspender ejecuciones programadas por inactividad](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). Consulta Actions si aparece el aviso de datos antiguos. El flujo no se dispara por cada commit.

El workflow prueba el proyecto, descarga los datos y guarda ambos JSON en un solo commit. El artefacto de [Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) contiene únicamente `index.html`, `css/`, `js/` y los dos JSON. Si fallan las pruebas, la descarga, la validación o el push, se omite la publicación. Si falla el despliegue, el repositorio puede tener una copia más reciente que el sitio. Corrige el problema y ejecuta el workflow de nuevo.

## Actualización manual en local

Si ya tienes la variable de entorno `FOOTBALL_DATA_API_KEY`, ejecuta `node scripts/update-data.js`. También puedes usar `npm run update`. En PowerShell puedes introducir la clave sin escribirla en el historial con este bloque.

```powershell
$clave = Read-Host "Clave de Football-Data.org" -AsSecureString
try {
    $env:FOOTBALL_DATA_API_KEY = [System.Net.NetworkCredential]::new("", $clave).Password
    node scripts/update-data.js
} finally {
    Remove-Item Env:FOOTBALL_DATA_API_KEY -ErrorAction SilentlyContinue
    $clave.Dispose()
}
```

Recarga el navegador. La ejecución local solo cambia `data/`. Si falla, revisa la clave y la conexión. Un HTTP 403 puede indicar falta de acceso y un 429 indica que conviene esperar antes de repetir. No compartas la clave ni respuestas sin revisar en incidencias.

## Datos y arquitectura

El [plan gratuito](https://www.football-data.org/pricing) incluye tablas, calendario y resultados con posibles retrasos. [LaLiga figura en su cobertura](https://www.football-data.org/coverage). El límite anunciado es de 10 consultas por minuto. Según la [documentación v4 de competiciones](https://docs.football-data.org/general/v4/competition.html), sin filtros se utiliza la temporada actual del proveedor.

Cada sincronización hace dos GET con `X-Auth-Token` desde Node.

| Recurso en https://api.football-data.org/v4 | Archivo | Contenido |
| --- | --- | --- |
| `/competitions/PD/standings` | `data/standings.json` | Tabla TOTAL con ID, nombre, escudo, posición, puntos, PJ, victorias, empates, derrotas y diferencia de goles |
| `/competitions/PD/matches` | `data/matches.json` | Jornada actual y todos los partidos con ID, jornada, fecha UTC, estado, clubes por ID y marcador disponible |

- `scripts/football-data-client.js` normaliza solo los campos necesarios. Ambos archivos comparten temporada y fecha de actualización UTC.
- `js/data-service.js` valida formatos y versiones. Antes de guardar se exigen 20 equipos, 38 jornadas, 380 encuentros, un partido por equipo y jornada y cada cruce de ida y vuelta una sola vez. Si el proveedor aún no ofrece el calendario completo al cambiar de temporada, se conserva la última copia válida. Si cambia el formato de la liga, habrá que adaptar esta comprobación.
- `scripts/update-data.js` prepara ambos archivos en un directorio temporal y restaura la tabla anterior si falla la sustitución del calendario. Conserva los archivos iniciales en el repositorio.
- `js/match-analyzer.js` cruza por ID, ordena y filtra en memoria. `js/app.js` carga los dos JSON mediante rutas relativas y presenta las vistas. Los escudos se solicitan como imágenes públicas al dominio de escudos del proveedor. Si no están disponibles aparecen iniciales.
- `js/config.js` centraliza estados, zona horaria, aviso de antigüedad (36 horas) y escala de colores. El frontend nunca necesita la clave.

## Interpretación y límites

La diferencia es `Math.abs(posiciónLocal - posiciónVisitante)`. El índice es `diferencia / (equipos - 1) * 100`. Entre el 1.º y el 20.º hay 19 puestos, equivalentes a 100/100. El cálculo conserva los decimales y la pantalla redondea el índice. La escala es baja de 0 a 4, moderada de 5 a 9, alta de 10 a 14 y muy alta de 15 a 19.

Se ordena por diferencia descendente, fecha ascendente e ID ascendente. Los encuentros sin fecha van al final de su grupo. Si falta un equipo, el partido aparece como no evaluable y queda fuera de filtros que exijan posiciones. El selector usa las jornadas presentes y conserva los aplazados en su jornada original. Se parte de la [jornada indicada por el proveedor](https://docs.football-data.org/general/v4/policies.html) y se avanza a la siguiente pendiente si aquella ya terminó.

La misma tabla actual se aplica a encuentros pasados y futuros. El índice no estima probabilidades, rendimiento histórico ni ventaja de campo. La jornada y los marcadores reflejan la última descarga válida. Los resultados no se actualizan en directo. El horario de los partidos sin confirmar puede variar.

Football data provided by the Football-Data.org API. Los escudos pertenecen a sus titulares. Consulta las [condiciones del proveedor](https://www.football-data.org/client/register) sobre atribución, vigencia de la suscripción y derechos de uso.