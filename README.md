# Claude Code — status line custom

Status bar de una línea para Claude Code. Un solo archivo Node, **cero dependencias**:
no instala nada, no lee variables de entorno, no ejecuta comandos. Lee el JSON de la
sesión por stdin y escribe la línea por stdout.

```
📁 cgas-mobile-ui | 🌿 Sprints/Sprint10/JR/BUG-30315 | 🤖 Opus 5 (1M) (xhigh,think) | ⚙ code-reviewer-pwa | ⇅ PR#5428 approved | ⚡ ██████░░░░░░░░ 43% ctx | 💰 $3.65 | +412/-87 | 5h █░░░░░░░ 18% ↺3h12m  7d █████░░░ 64% ↺2d4h
```

## Contenido

| Archivo             | Para qué                                                        |
| ------------------- | --------------------------------------------------------------- |
| `statusline.js`     | La status line. Es lo único que hace falta.                     |
| `install.js`        | Instalador: copia el script y parchea `settings.json`.          |
| `sample-input.json` | Sesión de ejemplo, para previsualizar sin instalar nada.        |

## Instalación — un comando

Requiere **Node** en el `PATH` (probado en v24; cualquier v18+ anda) y acceso al repo
(es privado: `gh auth login` o credenciales de git para GitHub).

```bash
npx --yes github:Joaco1916/claude-statusline             # instala
npx --yes github:Joaco1916/claude-statusline --dry-run   # muestra qué va a tocar, sin escribir
```

Funciona igual en PowerShell, cmd, Git Bash, macOS y Linux. Queda **global**: se escribe
en `~/.claude/settings.json` (scope de usuario), así que aplica a toda sesión de Claude
Code por consola, en cualquier carpeta. Solo la pisaría un `statusLine` definido en el
`.claude/settings.json` de un proyecto puntual.

Para **actualizar** a la última versión del repo, el mismo comando.

Desde un clon local también sirve: `node install.js [--dry-run]`.

Qué hace exactamente:

1. Copia `statusline.js` a `~/.claude/statusline.js`.
2. En `~/.claude/settings.json` setea **solo** la clave `statusLine` — el resto de la
   config queda intacta. Si el archivo no existe, lo crea.
3. Respalda con sufijo `.bak-<timestamp>` todo lo que vaya a sobrescribir.

Después, reiniciá Claude Code.

### A mano

Copiá `statusline.js` donde quieras y agregá a `~/.claude/settings.json`:

```json
{
  "statusLine": {
    "type": "command",
    "command": "node C:/Users/TU_USUARIO/.claude/statusline.js",
    "padding": 0
  }
}
```

> **Windows:** la ruta del `command` va con **forward slashes**. Con backslashes el
> string se mastica al pasar por el shell y la status line queda muda — sin error visible.

## Previsualizar sin instalar

```bash
node statusline.js < sample-input.json
```

Útil también para iterar los colores: editás, corrés, ves.

## Qué muestra cada campo

Todos son opcionales: cada bloque aparece **solo si la sesión trae el dato**, así que en
una sesión sin PR, sin agente o sin rate limits la barra se acorta sola.

| Bloque              | Fuente                                            |
| ------------------- | ------------------------------------------------- |
| 📁 dir / repo       | `workspace.repo.name`, con fallback a `cwd`       |
| 🌿 rama             | `worktree.branch` / `workspace.git_worktree`      |
| 🤖 modelo           | `model.display_name` + `(effort, fast, think)`    |
| ⚙ agente            | `agent.name` (solo en subagentes)                 |
| ⇅ PR                | `pr.number` + `pr.review_state`                   |
| ⚡ contexto          | `context_window.used_percentage`, barra + emoji   |
| 💰 costo            | `cost.total_cost_usd`                             |
| +/- líneas          | `cost.total_lines_added` / `_removed`             |
| 5h / 7d             | `rate_limits.*.used_percentage` + tiempo a reset  |

Notas:

- **El costo es una estimación equivalente-API, no lo facturado.** En Pro/Max la
  suscripción es plana y este número no se cobra.
- El monto se formatea con `en-US` y 2 decimales a propósito: en locale `es-AR` un
  `$3.65` sin decimales fijos se puede leer como 3649.
- Los umbrales de emoji del contexto son 20 / 70 / 90 % (`emojiFor`).
- Las barras de rate limit solo existen en cuentas Claude.ai Pro/Max.

Schema completo de la entrada: https://code.claude.com/docs/en/statusline

## Personalizar

Todo está arriba del archivo y es editable sin tocar la lógica:

- **Colores:** las constantes `YELLOW`, `CYAN`, `MAGENTA`, … son truecolor
  (`\x1b[38;2;r;g;b m`). Requiere una terminal con 24-bit color — Windows Terminal,
  iTerm2, Alacritty, WezTerm. En una consola de 16 colores los códigos se degradan feo.
- **Separador:** `SEP` (` | ` gris tenue).
- **Ancho de las barras:** el segundo argumento de `bar(pct, width)` — 14 para el
  contexto, 8 para los rate limits.
- **Gradiente:** `gradient(pct)` interpola verde → amarillo → rojo.
- **Dos líneas en vez de una:** `render()` hoy une `buildLine1` y `buildLine2` con `SEP`.
  Cambiá ese `return` por `` `${line1}\n${line2}` `` y quedan apiladas.
